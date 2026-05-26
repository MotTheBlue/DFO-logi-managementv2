import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { supabaseClient } from '../api/SupabaseClient.js';
import { Settings } from '../core/Settings.js';

export class GlobalInventoryManager {
    static globalItems = [];
    static currentCrateSort = { column: 'name', direction: 'asc' };
    static currentSort = { column: 'qty', direction: 'desc' };

    static computeGlobalInventory() {
        let itemMap = {};

        // Iterate over all stockpiles
        State.globalStockpiles.forEach(sp => {
            const inv = State.globalInventories[sp.id];
            if (!Array.isArray(inv)) return;
            
            inv.forEach(item => {
                let isCrate = false;
                let originalQty = parseInt(item.qty) || 0;
                let qty = originalQty;
                if (qty <= 0) return;
                
                let itemName = item.name ? String(item.name).trim() : "Unknown Item";
                if (!itemName) itemName = "Unknown Item";
                
                // --- CRATE CONVERSION LOGIC ---
                let baseName = itemName;
                let lower = baseName.toLowerCase();
                if (lower.endsWith("(crate)")) {
                    baseName = baseName.substring(0, baseName.length - 7).trim();
                } else if (lower.endsWith("crate")) {
                    baseName = baseName.substring(0, baseName.length - 5).trim();
                }
                
                let crateMultiplier = State.globalItemsConfig[itemName] || State.globalItemsConfig[baseName] || 1;
                
                if (baseName !== itemName && baseName.length > 0) {
                    itemName = baseName;
                    qty = originalQty * crateMultiplier;
                    isCrate = true;
                }
                // ------------------------------
                
                if (!itemMap[itemName]) {
                    itemMap[itemName] = {
                        name: itemName,
                        totalQty: 0,
                        individualQty: 0,
                        cratedQty: 0,
                        locations: []
                    };
                }
                
                itemMap[itemName].totalQty += qty;
                if (isCrate) itemMap[itemName].cratedQty += originalQty;
                else itemMap[itemName].individualQty += originalQty;
                
                // Track location
                let locName = sp.display_name || sp.name;
                
                // Merge quantities if the stockpile already exists (e.g. they had both base items and crates in the same stockpile)
                let existingLoc = itemMap[itemName].locations.find(l => l.spName === locName && l.hex === sp.hex);
                if (!existingLoc) {
                    existingLoc = {
                        spName: locName,
                        hex: sp.hex,
                        qty: 0,
                        individualQty: 0,
                        cratedQty: 0
                    };
                    itemMap[itemName].locations.push(existingLoc);
                }
                
                existingLoc.qty += qty;
                if (isCrate) {
                    existingLoc.cratedQty += originalQty;
                } else {
                    existingLoc.individualQty += originalQty;
                }
            });
        });

        // Convert map to array
        this.globalItems = Object.values(itemMap);
        this.renderAll();
        this.renderCrateSettings();
    }

    static applyFilters() {
        let searchTerm = "";
        let searchInput = document.getElementById('searchGlobalItem');
        if (searchInput) searchTerm = searchInput.value.toLowerCase();
        
        let filterPinned = document.getElementById('filterGlobalPinned')?.checked || false;
        let filterTarget = document.getElementById('filterGlobalTarget')?.checked || false;
        let filterPriority = document.getElementById('filterGlobalPriority')?.value || 'any';

        let filtered = this.globalItems.filter(item => {
            if (searchTerm !== "") {
                let lowerName = item.name ? String(item.name).toLowerCase() : "";
                if (!lowerName.includes(searchTerm)) return false;
            }
            
            let s = State.globalItemSettings[item.name];
            
            if (filterPinned && (!s || !s.is_pinned)) return false;
            
            let target = s ? (parseInt(s.target) || 0) : 0;
            if (filterTarget && target <= 0) return false;
            
            let prio = s ? (s.priority || 0) : 0;
            if (filterPriority !== 'any') {
                if (parseInt(filterPriority) !== prio) return false;
            }
            
            return true;
        });

        return filtered;
    }

    static toggleDynamicPriority(checkbox) {
        let isEnabled = checkbox.checked ? 'true' : 'false';
        State.globalSettings['dynamic_priority'] = isEnabled;
        
        supabaseClient.from('global_settings').upsert({
            key: 'dynamic_priority',
            value: isEnabled
        }).then(({ error }) => {
            if (error) UIManager.showToast("Failed to save dynamic priority setting", "error");
        });
        
        this.renderAll();
    }

    static getEffectivePriority(item, s) {
        let isDynamic = State.globalSettings['dynamic_priority'] === 'true';
        let target = s ? (parseInt(s.target) || 0) : 0;
        let manualPrio = s ? (s.priority || 0) : 0;
        let isItemDynamic = s ? (s.is_dynamic !== false) : true;
        
        if (isDynamic && isItemDynamic && target > 0) {
            let progress = item.totalQty / target;
            if (progress >= 1.0) return 0;
            if (progress < 0.30) return 1;
            if (progress < 0.50) return 2;
            if (progress < 0.70) return 3;
            if (progress < 0.80) return 4;
            return 5;
        }
        return manualPrio;
    }

    static actionSort(column) {
        if (this.currentSort.column === column) {
            this.currentSort.direction = this.currentSort.direction === 'asc' ? 'desc' : 'asc';
        } else {
            this.currentSort.column = column;
            this.currentSort.direction = column === 'qty' ? 'desc' : 'asc';
        }
        this.renderGlobalTable();
    }

    static sortData(data) {
        return data.sort((a, b) => {
            let valA, valB;
            if (this.currentSort.column === 'qty') {
                valA = a.totalQty;
                valB = b.totalQty;
            } else {
                valA = a.name ? String(a.name).toLowerCase() : "";
                valB = b.name ? String(b.name).toLowerCase() : "";
            }

            if (valA < valB) return this.currentSort.direction === 'asc' ? -1 : 1;
            if (valA > valB) return this.currentSort.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }

    static updateSortIcons() {
        const columns = ['name', 'qty'];
        columns.forEach(col => {
            const iconEl = document.getElementById(`sort-global-${col}`);
            if (iconEl) {
                if (this.currentSort.column === col) {
                    iconEl.innerHTML = this.currentSort.direction === 'asc' ? ' ▲' : ' ▼';
                } else {
                    iconEl.innerHTML = '';
                }
            }
        });
    }

    static renderGlobalTable() {
        const tbody = document.getElementById('globalInventoryBody');
        if (!tbody) return;

        let data = this.applyFilters();
        data = this.sortData(data);
        this.updateSortIcons();

        if (data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="3" style="text-align: center; padding:30px; color:#64748b;">No items found.</td></tr>`;
            return;
        }

        let html = '';

        data.forEach(item => {
            let s = State.globalItemSettings[item.name];
            let prio = GlobalInventoryManager.getEffectivePriority(item, s);
            let target = s ? (parseInt(s.target) || 0) : 0;
            let isPinned = s ? s.is_pinned : false;
            
            let pClass = prio > 0 ? `priority-${prio}` : '';
            let rom = ["", "I", "II", "III", "IV", "V"][prio] || "";
            
            let iconHtml = State.globalItemSettings[item.name]?.item_icon 
                ? `<img src="${UIManager.escapeHtml(State.globalItemSettings[item.name].item_icon)}" referrerpolicy="no-referrer" style="width: 20px; height: 20px; object-fit: contain; vertical-align: middle; margin-right: 8px; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.5));">` 
                : '';
            
            let rowStyle = prio > 0 ? `background-color: var(--prio-${prio}-bg);` : 
                           (isPinned ? 'background-color: #112211;' : '');
            
            html += `<tr class="data-row" style="${rowStyle} cursor: pointer;" onclick="if(event.target.tagName !== 'BUTTON' && event.target.tagName !== 'svg' && event.target.tagName !== 'path' && event.target.tagName !== 'circle' && event.target.tagName !== 'line') { this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'table-row' : 'none'; }">
                <td style="width: 45%;">
                    <div style="display:flex; align-items:center; color: white;">
                        ${prio > 0 ? `<span class="priority-num ${pClass}">${rom}</span> ` : ''}${iconHtml}${UIManager.escapeHtml(item.name)}
                    </div>
                </td>
                <td style="font-weight: 600; width: 35%;">
                    ${target > 0 
                        ? `<span class="goal-text ${target > 0 ? (item.totalQty >= target ? 'goal-met' : item.totalQty >= target * 0.5 ? 'goal-halfway' : 'goal-under') : ''}">${item.totalQty.toLocaleString()} / ${target.toLocaleString()}</span>` 
                        : `<span style="color: white;">${item.totalQty.toLocaleString()}</span>`}
                </td>
                <td style="text-align: right; width: 20%;">
                    <button class="btn btn-secondary" style="padding: 4px 8px; font-size: 11px; margin-right: 4px; ${isPinned ? 'background-color: #112211; color: #10b981; border-color: #112211;' : ''}" onclick="GlobalInventoryManager.actionToggleSetting(event, '${UIManager.escapeHtml(item.name).replace(/'/g, "\\'")}', 'is_pinned')" title="Toggle Pin">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><line x1="12" x2="12" y1="17" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 11.2V6a3 3 0 0 0-6 0v5.2a2 2 0 0 1-1.11 1.35l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>
                    </button>
                    <button class="btn btn-secondary" style="padding: 4px 8px; font-size: 11px; margin-right: 4px;" onclick="GlobalInventoryManager.actionSetPriority(event, '${UIManager.escapeHtml(item.name).replace(/'/g, "\\'")}')" title="Set Priority">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>
                    </button>
                    <button class="btn btn-secondary" style="padding: 4px 8px; font-size: 11px;" onclick="GlobalInventoryManager.actionSetTarget(event, '${UIManager.escapeHtml(item.name).replace(/'/g, "\\'")}', ${target})" title="Set Global Target">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
                    </button>
                </td>
            </tr>`;
            
            let breakdownHtml = `<div style="padding: 10px 10px 10px 20px; display: flex; flex-direction: column; gap: 4px;">`;
            let sortedLocations = [...item.locations].sort((a, b) => b.qty - a.qty);
            sortedLocations.forEach(loc => {
                let locBreakdown = '';
                if (loc.cratedQty > 0 && loc.individualQty > 0) {
                    locBreakdown = `<div style="color:#94a3b8; font-size:11px; margin-top:2px;">${loc.individualQty.toLocaleString()} Individual • ${loc.cratedQty.toLocaleString()} Crates</div>`;
                } else if (loc.cratedQty > 0) {
                    locBreakdown = `<div style="color:#94a3b8; font-size:11px; margin-top:2px;">${loc.cratedQty.toLocaleString()} Crates</div>`;
                }
                
                let safeSpName = UIManager.escapeHtml(loc.spName).replace(/'/g, "\\'");
                breakdownHtml += `<div class="stockpile-row" style="padding: 8px 12px; border: 1px solid var(--panel-border); background: #222; border-radius: 2px; display: flex; justify-content: space-between; align-items: flex-start; cursor: pointer;" onmouseover="this.style.background='#2a2a2a'" onmouseout="this.style.background='#222'" onclick="GlobalInventoryManager.copyStockpileName('${safeSpName}')" title="Click to copy name">
                    <div style="display:flex; flex-direction:column; flex: 1;">
                        <span style="font-size: 13px; line-height: 1.2; color: white;">${UIManager.escapeHtml(loc.spName)} <span style="color:#64748b; font-size:11px;">(${UIManager.escapeHtml(loc.hex)})</span></span>
                        ${locBreakdown}
                    </div>
                    <span style="font-weight: 600; color: var(--accent);">${loc.qty.toLocaleString()}</span>
                </div>`;
            });
            breakdownHtml += `</div>`;

            html += `<tr style="display: none; background: #111;">
                <td colspan="3" style="padding: 0; border-top: 1px solid #333;">
                    ${breakdownHtml}
                </td>
            </tr>`;
        });

        tbody.innerHTML = html;
    }

    static renderPinnedItems() {
        const container = document.getElementById('pinnedItemsContainer');
        const section = document.getElementById('pinnedItemsSection');
        if (!container || !section) return;

        let activeItems = this.globalItems.filter(i => {
            let s = State.globalItemSettings[i.name];
            return s && (s.is_pinned || s.priority > 0 || parseInt(s.target) > 0);
        });
        
        if (activeItems.length === 0) {
            section.style.display = 'none';
            return;
        }

        section.style.display = 'block';
        let html = '';
        
        // Custom order check
        let customOrder = [];
        let enableDrag = Settings.get('enable_reordering');
        if (enableDrag) {
            try {
                customOrder = JSON.parse(localStorage.getItem('globalOrder')) || [];
            } catch (e) {}
        }
        
        // Sort items: if drag enabled, use custom order first. Otherwise use priority, then name.
        activeItems.sort((a, b) => {
            if (enableDrag && customOrder.length > 0) {
                let indexA = customOrder.indexOf(a.name);
                let indexB = customOrder.indexOf(b.name);
                if (indexA !== -1 && indexB !== -1) return indexA - indexB;
                if (indexA !== -1) return -1;
                if (indexB !== -1) return 1;
            }
            
            let aPrio = GlobalInventoryManager.getEffectivePriority(a, State.globalItemSettings[a.name]);
            let bPrio = GlobalInventoryManager.getEffectivePriority(b, State.globalItemSettings[b.name]);
            let sortAPrio = aPrio === 0 ? 99 : aPrio;
            let sortBPrio = bPrio === 0 ? 99 : bPrio;
            if (sortAPrio !== sortBPrio) return sortAPrio - sortBPrio;
            
            return String(a.name).localeCompare(String(b.name));
        });

        activeItems.forEach(item => {
            let s = State.globalItemSettings[item.name];
            let prio = GlobalInventoryManager.getEffectivePriority(item, s);
            let target = parseInt(s?.target) || 0;
            let q = item.totalQty;
            
            let pClass = prio > 0 ? `priority-${prio}` : '';
            let rom = ["", "I", "II", "III", "IV", "V"][prio] || "";
            let dragAttr = enableDrag ? `draggable="true"` : ``;
            let borderStyle = prio > 0 ? `border: 1px solid var(--prio-${prio});` : '';
            let bgStyle = prio > 0 ? `background-color: var(--prio-${prio}-bg);` : '';
            
            let statusClass = target > 0 ? (q >= target ? 'goal-met' : q >= target * 0.5 ? 'goal-halfway' : 'goal-under') : '';
            let targetDisplay = target > 0 ? `<span class="goal-text ${statusClass}" style="margin-left: 8px; font-size: 14px;">/ ${target.toLocaleString()}</span>` : '';

            let iconHtml = State.globalItemSettings[item.name]?.item_icon 
                ? `<img src="${UIManager.escapeHtml(State.globalItemSettings[item.name].item_icon)}" referrerpolicy="no-referrer" style="width: 20px; height: 20px; object-fit: contain; vertical-align: middle; margin-right: 8px; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.5));">` 
                : '';

            html += `<div class="global-item-row draggable-global-card" ${dragAttr} data-name="${UIManager.escapeHtml(item.name)}" style="padding: 10px 14px; border-bottom: 1px solid var(--panel-border); background: ${prio > 0 ? `var(--prio-${prio}-bg)` : 'transparent'}; border-left: ${prio > 0 ? `3px solid var(--prio-${prio})` : 'none'};">
                <details style="cursor: pointer; width: 100%;" name="globalAccordion" ontoggle="GlobalInventoryManager.handleAccordion(this)">
                    <summary style="display: flex; justify-content: space-between; align-items: center; list-style: none; outline: none; user-select: none;">
                        <span style="font-weight: 500; font-size: 15px; color: white; display: flex; align-items: center;">
                            ${prio > 0 ? `<span class="priority-num ${pClass}" style="font-size:13px; margin-right: 8px;">${rom}</span>` : ''} 
                            ${iconHtml}${UIManager.escapeHtml(item.name)}
                        </span>
                        <div>
                            ${target > 0 
                                ? `<span class="goal-text ${statusClass}" style="font-weight: 700; font-size: 15px;">${q.toLocaleString()} / ${target.toLocaleString()}</span>` 
                                : `<span style="font-weight: 700; color: white; font-size: 15px;">${q.toLocaleString()}</span>`}
                        </div>
                    </summary>
                    <div style="padding: 10px 0 5px 20px; display: flex; flex-direction: column; gap: 4px;">`;
            
            let sortedLocations = [...item.locations].sort((a, b) => b.qty - a.qty);
            sortedLocations.forEach(loc => {
                let breakdown = '';
                if (loc.cratedQty > 0 && loc.individualQty > 0) {
                    breakdown = `<div style="color:#94a3b8; font-size:11px; margin-top:2px;">${loc.individualQty.toLocaleString()} Individual • ${loc.cratedQty.toLocaleString()} Crates</div>`;
                } else if (loc.cratedQty > 0) {
                    breakdown = `<div style="color:#94a3b8; font-size:11px; margin-top:2px;">${loc.cratedQty.toLocaleString()} Crates</div>`;
                }
                
                let safeSpName = UIManager.escapeHtml(loc.spName).replace(/'/g, "\\'");
                html += `<div class="stockpile-row" style="padding: 8px 12px; border: 1px solid var(--panel-border); background: #222; border-radius: 2px; display: flex; justify-content: space-between; align-items: flex-start; cursor: pointer;" onmouseover="this.style.background='#2a2a2a'" onmouseout="this.style.background='#222'" onclick="GlobalInventoryManager.copyStockpileName('${safeSpName}')" title="Click to copy name">
                    <div style="display:flex; flex-direction:column; flex: 1;">
                        <span style="font-size: 13px; line-height: 1.2; color: white;">${UIManager.escapeHtml(loc.spName)} <span style="color:#64748b; font-size:11px;">(${UIManager.escapeHtml(loc.hex)})</span></span>
                        ${breakdown}
                    </div>
                    <span style="font-weight: 600; color: var(--accent);">${loc.qty.toLocaleString()}</span>
                </div>`;
            });

            html += `</div></details></div>`;
        });

        container.innerHTML = html;
        if (window.DragDropManager && enableDrag) {
            window.DragDropManager.initDragAndDrop();
        }
    }

    static handleAccordion(currentDetails) {
        if (!currentDetails.open) return;
        const container = document.getElementById('pinnedItemsContainer');
        if (!container) return;
        const allDetails = container.querySelectorAll('details');
        allDetails.forEach(d => {
            if (d !== currentDetails && d.open) {
                d.open = false;
            }
        });
    }

    static copyStockpileName(name) {
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(name).catch(e => console.log(e));
        } else {
            let textArea = document.createElement("textarea");
            textArea.value = name;
            textArea.style.position = "fixed";
            textArea.style.left = "-999999px";
            textArea.style.top = "-999999px";
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            try {
                document.execCommand('copy');
            } catch (error) {
                console.error('Fallback copy failed', error);
            }
            textArea.remove();
        }
        UIManager.showToast('Copied stockpile: ' + name, 'success');
    }

    static async actionToggleSetting(event, itemName, settingField) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        
        if (State.globalUserRole !== 'manager' && State.globalUserRole !== 'admin') { 
            UIManager.showToast("Only managers can change item settings.", "error"); 
            return; 
        }

        if (!State.globalItemSettings[itemName]) {
            State.globalItemSettings[itemName] = { is_pinned: false, priority: 0, target: 0 };
        }

        // Toggle the requested field
        let newVal = !State.globalItemSettings[itemName][settingField];
        State.globalItemSettings[itemName][settingField] = newVal;
        
        let currentState = State.globalItemSettings[itemName];

        this.renderAll();

        let req = supabaseClient.from('item_settings').upsert({ 
            item_name: itemName, 
            is_pinned: currentState.is_pinned, 
            priority: currentState.priority || 0,
            target: currentState.target || 0
        });

        const { error } = await req;

        if (error) {
            UIManager.showToast("Failed to save item setting: " + error.message, "error");
        } else {
            UIManager.showToast(newVal ? `Item pinned.` : `Item unpinned.`, "success");
        }
    }

    static actionSetPriority(event, itemName) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        
        if (State.globalUserRole !== 'manager' && State.globalUserRole !== 'admin') { 
            UIManager.showToast("Only managers can set priority.", "error"); 
            return; 
        }

        document.querySelectorAll('.inline-popover').forEach(el => el.remove());
        
        let td = event.currentTarget.closest('td');
        td.style.position = 'relative';
        let popover = document.createElement('div');
        popover.className = 'inline-popover';
        popover.style.cssText = 'position: absolute; right: 40px; top: -10px; background: #222; border: 1px solid var(--panel-border); padding: 6px; border-radius: 2px; display: flex; gap: 4px; z-index: 100;';
        
        let html = '';
        for(let i=1; i<=5; i++) {
            html += `<button class="btn" style="padding:4px 8px; font-size:12px; background:var(--prio-${i}); color:white;" onclick="GlobalInventoryManager.commitPriority('${itemName}', ${i})">${i}</button>`;
        }
        html += `<button class="btn btn-secondary" style="padding:4px 8px; font-size:12px;" onclick="GlobalInventoryManager.commitPriority('${itemName}', 0)">0</button>`;
        html += `<div style="border-left:1px solid var(--panel-border); margin:0 4px;"></div>`;
        html += `<button class="btn btn-secondary" style="padding:4px 8px; font-size:12px; color:var(--accent);" onclick="GlobalInventoryManager.commitPriority('${itemName}', 'auto')">Auto</button>`;
        
        popover.innerHTML = html;
        td.appendChild(popover);
        
        setTimeout(() => {
            let closeHandler = (e) => {
                if (!popover.contains(e.target)) {
                    popover.remove();
                    document.removeEventListener('click', closeHandler);
                }
            };
            document.addEventListener('click', closeHandler);
        }, 10);
    }

    static async commitPriority(itemName, prioVal) {
        document.querySelectorAll('.inline-popover').forEach(el => el.remove());

        let isDynamic = prioVal === 'auto';
        let numericPrio = isDynamic ? 0 : parseInt(prioVal);

        if (!State.globalItemSettings[itemName]) {
            State.globalItemSettings[itemName] = { is_pinned: false, priority: 0, target: 0, is_dynamic: true };
        }
        
        State.globalItemSettings[itemName].priority = numericPrio;
        State.globalItemSettings[itemName].is_dynamic = isDynamic;
        let currentState = State.globalItemSettings[itemName];
        
        this.renderAll();

        const { error } = await supabaseClient.from('item_settings').upsert({
            item_name: itemName,
            is_pinned: currentState.is_pinned,
            priority: currentState.priority,
            target: currentState.target || 0,
            is_dynamic: currentState.is_dynamic
        });

        if (error) {
            UIManager.showToast("Failed to save priority", "error");
        } else {
            UIManager.showToast(isDynamic ? `Set ${itemName} to Auto Dynamic Priority.` : `Set ${itemName} to Priority ${numericPrio}.`, "success");
        }
    };

    static actionSetTarget(event, itemName, currentTarget) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        
        if (State.globalUserRole !== 'manager' && State.globalUserRole !== 'admin') { 
            UIManager.showToast("Only managers can set targets.", "error"); 
            return; 
        }

        document.querySelectorAll('.inline-popover').forEach(el => el.remove());
        
        let td = event.currentTarget.closest('td');
        td.style.position = 'relative';
        
        let popover = document.createElement('div');
        popover.className = 'inline-popover';
        popover.style.cssText = 'position: absolute; right: 10px; top: -10px; background: #222; border: 1px solid var(--panel-border); padding: 6px; border-radius: 2px; display: flex; gap: 4px; z-index: 100; align-items:center;';
        
        popover.innerHTML = `
            <input type="number" id="inlineTargetInput" value="${currentTarget}" style="width:70px; padding:4px; font-size:12px; background:#111; border:1px solid var(--panel-border); color:white; outline:none; border-radius:2px;">
            <button class="btn btn-primary" style="padding:4px 8px; font-size:12px;" onclick="GlobalInventoryManager.commitTarget('${UIManager.escapeHtml(itemName).replace(/'/g, "\\'")}', document.getElementById('inlineTargetInput').value)">✓</button>
        `;
        td.appendChild(popover);
        
        const inputEl = document.getElementById('inlineTargetInput');
        inputEl.focus();
        inputEl.select();
        inputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                GlobalInventoryManager.commitTarget(itemName, e.target.value);
            }
        });
        
        setTimeout(() => {
            let closeHandler = (e) => {
                if (!popover.contains(e.target)) {
                    popover.remove();
                    document.removeEventListener('click', closeHandler);
                }
            };
            document.addEventListener('click', closeHandler);
        }, 10);
    }

    static async commitTarget(itemName, targetValue) {
        document.querySelectorAll('.inline-popover').forEach(el => el.remove());
        let target = parseInt(targetValue);
        if (isNaN(target) || target < 0) {
            UIManager.showToast("Invalid target.", "error");
            return;
        }

        if (!State.globalItemSettings[itemName]) {
            State.globalItemSettings[itemName] = { is_pinned: false, priority: 0, target: 0 };
        }

        State.globalItemSettings[itemName].target = target;
        if (target > 0) {
            State.globalItemSettings[itemName].is_pinned = true;
        }
        let currentState = State.globalItemSettings[itemName];

        this.renderAll();

        const { error } = await supabaseClient.from('item_settings').upsert({ 
            item_name: itemName, 
            is_pinned: currentState.is_pinned, 
            priority: currentState.priority || 0,
            target: target
        });

        if (error) {
            UIManager.showToast("Failed to save target: " + error.message, "error");
        } else {
            UIManager.showToast(`Target updated for ${itemName}.`, "success");
        }
    };

    static renderAll() {
        let dpToggle = document.getElementById('toggleDynamicPriority');
        if (dpToggle) dpToggle.checked = State.globalSettings['dynamic_priority'] === 'true';

        this.renderGlobalTable();
        this.renderPinnedItems();
    }

    static renderCrateSettings() {
        const tbody = document.getElementById('crateSettingsBody');
        if (!tbody) return;

        let searchTerm = "";
        let searchInput = document.getElementById('searchCrateItem');
        if (searchInput) searchTerm = searchInput.value.toLowerCase();

        // Gather all known items
        let allItems = new Set();
        this.globalItems.forEach(item => allItems.add(item.name));
        Object.keys(State.globalItemSettings).forEach(name => allItems.add(name));
        Object.keys(State.globalItemsConfig).forEach(name => allItems.add(name));

        let itemsArray = Array.from(allItems);

        itemsArray.sort((a, b) => {
            let valA, valB;
            if (this.currentCrateSort.column === 'name') {
                valA = a.toLowerCase();
                valB = b.toLowerCase();
            } else if (this.currentCrateSort.column === 'crate') {
                valA = State.globalItemsConfig[a] || 1;
                valB = State.globalItemsConfig[b] || 1;
            }
            if (valA < valB) return this.currentCrateSort.direction === 'asc' ? -1 : 1;
            if (valA > valB) return this.currentCrateSort.direction === 'asc' ? 1 : -1;
            // secondary sort by name if crate amounts are equal
            if (this.currentCrateSort.column === 'crate') {
                return a.toLowerCase().localeCompare(b.toLowerCase());
            }
            return 0;
        });

        // Update sort icons
        let iconName = document.getElementById('crateSortIconName');
        let iconCrate = document.getElementById('crateSortIconCrate');
        if (iconName) iconName.innerText = this.currentCrateSort.column === 'name' ? (this.currentCrateSort.direction === 'asc' ? '▲' : '▼') : '';
        if (iconCrate) iconCrate.innerText = this.currentCrateSort.column === 'crate' ? (this.currentCrateSort.direction === 'asc' ? '▲' : '▼') : '';

        let showOnlyCrates = document.getElementById('filterShowOnlyCrates')?.checked;

        let filtered = itemsArray.filter(name => {
            if (searchTerm !== "" && !name.toLowerCase().includes(searchTerm)) {
                return false;
            }
            if (showOnlyCrates) {
                let hasCrate = State.globalItemsConfig[name] && State.globalItemsConfig[name] > 1;
                if (!hasCrate) return false;
            }
            return true;
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="2" style="text-align: center; color: var(--text-secondary); padding: 15px;">No items found.</td></tr>`;
            return;
        }

        let html = '';
        filtered.forEach(name => {
            let crateCount = State.globalItemsConfig[name] || 1;
            let iconUrl = State.globalItemSettings[name]?.item_icon || "";
            
            html += `
            <tr style="border-bottom: 1px solid var(--panel-border);">
                <td style="color: var(--text-primary); font-weight: 500; padding: 10px; width: 50%;">
                    ${UIManager.escapeHtml(name)}
                </td>
                <td style="text-align: center; padding: 10px; width: 25%;">
                    <input type="text" id="icon_input_${encodeURIComponent(name).replace(/[^a-zA-Z0-9]/g, '_')}" value="${UIManager.escapeHtml(iconUrl)}" placeholder="Icon URL"
                        oninput="GlobalInventoryManager.actionUpdateIconLocal('${UIManager.escapeHtml(name).replace(/'/g, "\\'")}', this.value)"
                        style="width: 120px; padding: 4px; background: #111; color: white; border: 1px solid var(--panel-border); border-radius: 2px;">
                </td>
                <td style="text-align: right; padding: 10px; width: 25%;">
                    <div style="display: flex; justify-content: flex-end; align-items: center; gap: 10px;">
                        <input type="number" id="crate_input_${encodeURIComponent(name).replace(/[^a-zA-Z0-9]/g, '_')}" value="${crateCount}" min="1" 
                            oninput="GlobalInventoryManager.actionUpdateCrateLocal('${UIManager.escapeHtml(name).replace(/'/g, "\\'")}', this.value)"
                            style="width: 60px; padding: 4px; background: #111; color: white; border: 1px solid var(--panel-border); border-radius: 2px; text-align: center;">
                    </div>
                </td>
            </tr>`;
        });

        tbody.innerHTML = html;
    }

    static actionSortCrate(column) {
        if (this.currentCrateSort.column === column) {
            this.currentCrateSort.direction = this.currentCrateSort.direction === 'asc' ? 'desc' : 'asc';
        } else {
            this.currentCrateSort.column = column;
            this.currentCrateSort.direction = 'asc';
        }
        this.renderCrateSettings();
    }

    static actionUpdateIconLocal(itemName, value) {
        if (!State.globalItemSettings[itemName]) {
            State.globalItemSettings[itemName] = { is_pinned: false, priority: 0, target: 0 };
        }
        State.globalItemSettings[itemName].item_icon = value.trim();
        if (!State.dirtyItems) State.dirtyItems = new Set();
        State.dirtyItems.add(itemName);
    }

    static actionUpdateCrateLocal(itemName, value) {
        let newVal = parseInt(value, 10);
        if (isNaN(newVal) || newVal < 1) newVal = 1;
        State.globalItemsConfig[itemName] = newVal;
        if (!State.dirtyItems) State.dirtyItems = new Set();
        State.dirtyItems.add(itemName);
    }

    static async actionSaveAllCrateSettings(event) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        
        if (State.globalUserRole !== 'manager' && State.globalUserRole !== 'admin') { 
            UIManager.showToast("Only managers can change crate settings.", "error"); 
            return; 
        }

        if (!State.dirtyItems || State.dirtyItems.size === 0) {
            UIManager.showToast("No changes to save.", "info");
            return;
        }

        const btnElem = document.getElementById('saveAllCrateSettingsBtn');
        let originalHtml = "";
        if (btnElem) {
            originalHtml = btnElem.innerHTML;
            btnElem.innerHTML = "⏳ Saving...";
            btnElem.disabled = true;
        }

        const rowsToSave = [];
        for (let itemName of State.dirtyItems) {
            let crateCount = State.globalItemsConfig[itemName] || 1;
            let currentState = State.globalItemSettings[itemName] || { is_pinned: false, priority: 0, target: 0 };
            
            rowsToSave.push({
                item_name: itemName,
                crate_amount: crateCount,
                item_icon: currentState.item_icon || null,
                is_pinned: currentState.is_pinned || false,
                priority: currentState.priority || 0,
                target: currentState.target || 0
            });
        }

        const { error } = await supabaseClient.from('item_settings').upsert(rowsToSave, { onConflict: 'item_name' });

        if (btnElem) {
            btnElem.innerHTML = originalHtml;
            btnElem.disabled = false;
        }
        
        if (error) {
            console.error("Error saving crate settings:", error);
            UIManager.showToast("Failed to save crate settings.", "error");
        } else {
            UIManager.showToast(`Saved settings for ${rowsToSave.length} items.`, "success");
            State.dirtyItems.clear();
            
            // Recompute inventory with new crate logic
            this.computeGlobalInventory();
        }
    }
}
