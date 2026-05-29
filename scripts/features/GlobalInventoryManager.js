import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { supabaseClient } from '../api/SupabaseClient.js';
import { Settings } from '../core/Settings.js';

export class GlobalInventoryManager {
    static globalItems = [];
    static currentSort = { column: 'crates', direction: 'desc' };

    static computeGlobalInventory() {
        let itemMap = {};

        // Iterate over all stockpiles
        State.globalStockpiles.forEach(sp => {
            const inv = State.globalInventories[sp.id];
            if (!Array.isArray(inv)) return;
            
            inv.forEach(item => {
                let originalQty = parseInt(item.qty) || 0;
                let qty = originalQty;
                
                let itemName = item.name ? String(item.name).trim() : "Unknown Item";
                if (!itemName) itemName = "Unknown Item";

                let isCrateItem = itemName.toLowerCase().endsWith("crate") || itemName.toLowerCase().endsWith("(crate)");
                let itemTarget = isCrateItem ? (parseInt(item.target_crates) || 0) : (parseInt(item.target) || 0);

                if (qty <= 0 && itemTarget <= 0) return;
                
                if (!itemMap[itemName]) {
                    itemMap[itemName] = {
                        name: itemName,
                        totalQty: 0,
                        locations: []
                    };
                }
                
                itemMap[itemName].totalQty += qty;
                
                // Track location
                let locName = sp.display_name || sp.name;
                
                let existingLoc = itemMap[itemName].locations.find(l => l.spName === locName && l.hex === sp.hex);
                if (!existingLoc) {
                    existingLoc = {
                        spName: locName,
                        hex: sp.hex,
                        qty: 0,
                        target: itemTarget
                    };
                    itemMap[itemName].locations.push(existingLoc);
                } else if (itemTarget > 0) {
                    existingLoc.target = itemTarget;
                }
                
                existingLoc.qty += qty;
            });
        });

        // Convert map to array
        this.globalItems = Object.values(itemMap);
        this.renderAll();
    }

    static applyFilters() {
        let searchTerm = "";
        let searchInput = document.getElementById('searchGlobalItem');
        if (searchInput) searchTerm = searchInput.value.toLowerCase();
        
        let filterPinned = document.getElementById('filterGlobalPinned')?.checked || false;
        let filterCratesOnly = document.getElementById('filterGlobalCratesOnly')?.checked || false;
        let filterPriority = document.getElementById('filterGlobalPriority')?.value || 'any';

        let filtered = this.globalItems.filter(item => {
            if (searchTerm !== "") {
                let displayName = UIManager.getDisplayName(item.name);
                if (!displayName.toLowerCase().includes(searchTerm)) return false;
            }
            
            let s = State.globalItemSettings[item.name];
            
            if (filterPinned && (!s || !s.is_pinned)) return false;
            
            if (filterCratesOnly) {
                let baseName = item.name;
                let lower = baseName.toLowerCase();
                if (lower.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
                else if (lower.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
                let isCrate = baseName !== item.name;
                let cm = State.globalItemsConfig[item.name.toLowerCase()] || State.globalItemsConfig[baseName.toLowerCase()] || 1;
                if (!isCrate && cm <= 1) return false;
            }
            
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
        let isItemDynamic = s ? (s.is_dynamic !== false) : true;
        let manualPrio = s ? (s.priority || 0) : 0;

        let lowerName = item.name ? String(item.name).toLowerCase() : "";
        let isCrate = lowerName.endsWith('(crate)') || lowerName.endsWith('crate');
        let baseName = item.name;
        if (isCrate) {
            if (lowerName.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
            else if (lowerName.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
        }
        
        let cm = State.globalItemsConfig[item.name.toLowerCase()] || State.globalItemsConfig[baseName.toLowerCase()] || 1;
        let filterCratesOnly = document.getElementById('filterGlobalCratesOnly')?.checked || false;
        
        let qtyVal = filterCratesOnly ? (isCrate ? item.totalQty : Math.floor(item.totalQty / cm)) : (isCrate ? item.totalQty * cm : item.totalQty);
        let targetVal = s ? (filterCratesOnly ? (parseInt(s.target_crates) || 0) : (parseInt(s.target) || 0)) : 0;

        if (isDynamic && isItemDynamic && targetVal > 0) {
            let progress = qtyVal / targetVal;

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
        let filterCratesOnly = document.getElementById('filterGlobalCratesOnly')?.checked || false;
        return data.sort((a, b) => {
            let valA, valB;
            if (this.currentSort.column === 'qty') {
                let aIsCrate = a.name.toLowerCase().endsWith('(crate)') || a.name.toLowerCase().endsWith('crate');
                let bIsCrate = b.name.toLowerCase().endsWith('(crate)') || b.name.toLowerCase().endsWith('crate');
                let aBaseName = a.name;
                if (aIsCrate) {
                    if (a.name.toLowerCase().endsWith("(crate)")) aBaseName = aBaseName.substring(0, aBaseName.length - 7).trim();
                    else if (a.name.toLowerCase().endsWith("crate")) aBaseName = aBaseName.substring(0, aBaseName.length - 5).trim();
                }
                let bBaseName = b.name;
                if (bIsCrate) {
                    if (b.name.toLowerCase().endsWith("(crate)")) bBaseName = bBaseName.substring(0, bBaseName.length - 7).trim();
                    else if (b.name.toLowerCase().endsWith("crate")) bBaseName = bBaseName.substring(0, bBaseName.length - 5).trim();
                }
                let aCm = State.globalItemsConfig[a.name.toLowerCase()] || State.globalItemsConfig[aBaseName.toLowerCase()] || 1;
                let bCm = State.globalItemsConfig[b.name.toLowerCase()] || State.globalItemsConfig[bBaseName.toLowerCase()] || 1;

                valA = filterCratesOnly ? (aIsCrate ? a.totalQty : Math.floor(a.totalQty / aCm)) : (aIsCrate ? a.totalQty * aCm : a.totalQty);
                valB = filterCratesOnly ? (bIsCrate ? b.totalQty : Math.floor(b.totalQty / bCm)) : (bIsCrate ? b.totalQty * bCm : b.totalQty);
            } else if (this.currentSort.column === 'target') {
                let sA = State.globalItemSettings[a.name] || {};
                let sB = State.globalItemSettings[b.name] || {};
                
                let aIsCrate = a.name.toLowerCase().endsWith('(crate)') || a.name.toLowerCase().endsWith('crate');
                let bIsCrate = b.name.toLowerCase().endsWith('(crate)') || b.name.toLowerCase().endsWith('crate');

                let aCm = State.globalItemsConfig[a.name.toLowerCase()] || 1;
                let bCm = State.globalItemsConfig[b.name.toLowerCase()] || 1;

                valA = filterCratesOnly ? (parseInt(sA.target_crates) || 0) : (aIsCrate ? (parseInt(sA.target_crates) * aCm) : (parseInt(sA.target) || 0));
                valB = filterCratesOnly ? (parseInt(sB.target_crates) || 0) : (bIsCrate ? (parseInt(sB.target_crates) * bCm) : (parseInt(sB.target) || 0));
            } else {
                valA = UIManager.getDisplayName(a.name).toLowerCase();
                valB = UIManager.getDisplayName(b.name).toLowerCase();
            }

            if (valA < valB) return this.currentSort.direction === 'asc' ? -1 : 1;
            if (valA > valB) return this.currentSort.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }

    static updateSortIcons() {
        const columns = ['name', 'qty', 'target'];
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

            let lowerName = item.name ? String(item.name).toLowerCase() : "";
            let isCrate = lowerName.endsWith('(crate)') || lowerName.endsWith('crate');
            let baseName = item.name;
            if (isCrate) {
                if (lowerName.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
                else if (lowerName.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
            }
            let cm = State.globalItemsConfig[item.name.toLowerCase()] || State.globalItemsConfig[baseName.toLowerCase()] || 1;
            let filterCratesOnly = document.getElementById('filterGlobalCratesOnly')?.checked || false;

            let displayQty = filterCratesOnly && !isCrate ? Math.floor(item.totalQty / cm) : item.totalQty;
            let target = s ? parseInt(s.target) || 0 : 0;
            let isPinned = s ? s.is_pinned : false;
            
            let pClass = prio > 0 ? `priority-${prio}` : '';
            let rom = ["", "I", "II", "III", "IV", "V"][prio] || "";
            
            let iconHtml = UIManager.getItemIconHtml(item.name, 20);
            
            let rowStyle = prio > 0 ? `background-color: var(--prio-${prio}-bg);` : 
                           (isPinned ? 'background-color: #112211;' : '');
            
            html += `<tr class="data-row" style="${rowStyle} cursor: pointer;" onclick="if(event.target.tagName !== 'BUTTON' && event.target.tagName !== 'svg' && event.target.tagName !== 'path' && event.target.tagName !== 'circle' && event.target.tagName !== 'line') { this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'table-row' : 'none'; }">
                <td style="width: 35%;">
                    <div style="display:flex; align-items:center; color: white;">
                        ${prio > 0 ? `<span class="priority-num ${pClass}">${rom}</span> ` : ''}${iconHtml}${UIManager.escapeHtml(UIManager.getDisplayName(item.name))}
                    </div>
                </td>
                <td style="font-weight: 600; width: 25%;">
                    <div class="${isCrate ? 'hover-tooltip' : ''}" style="${isCrate ? 'cursor:help;' : ''} display: inline-block;" ${isCrate && displayQty > 0 ? `data-tooltip="${(displayQty * cm).toLocaleString()} Total"` : ''}>
                        <span style="color: white;">${displayQty.toLocaleString()}</span>
                    </div>
                </td>
                <td style="font-weight: 600; width: 20%;">
                    ${target > 0 
                        ? `<div class="${isCrate ? 'hover-tooltip' : ''}" style="${isCrate ? 'cursor:help;' : ''} display: inline-block;" ${isCrate ? `data-tooltip="${(displayQty * cm).toLocaleString()} / ${(target * cm).toLocaleString()} Total"` : ''}><span class="goal-text ${displayQty >= target ? 'goal-met' : displayQty >= target * 0.5 ? 'goal-halfway' : 'goal-under'}">${target.toLocaleString()}</span></div>` 
                        : `<span style="color: #64748b;">-</span>`}
                </td>
                <td style="text-align: right; width: 20%;">
                    <button class="btn btn-secondary" style="padding: 4px 8px; font-size: 11px; margin-right: 4px; ${isPinned ? 'background-color: #112211; color: #10b981; border-color: #112211;' : ''}" onclick="GlobalInventoryManager.actionToggleSetting(event, '${UIManager.escapeHtml(item.name).replace(/'/g, "\\'")}', 'is_pinned')" title="Toggle Pin">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><line x1="12" x2="12" y1="17" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 11.2V6a3 3 0 0 0-6 0v5.2a2 2 0 0 1-1.11 1.35l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>
                    </button>
                    <button class="btn btn-secondary" style="padding: 4px 8px; font-size: 11px; margin-right: 4px;" onclick="GlobalInventoryManager.actionSetPriority(event, '${UIManager.escapeHtml(item.name).replace(/'/g, "\\'")}')" title="Set Priority">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>
                    </button>
                    <button class="btn btn-secondary" style="padding: 4px 8px; font-size: 11px;" onclick="GlobalInventoryManager.actionSetTarget(event, '${UIManager.escapeHtml(item.name).replace(/'/g, "\\'")}', ${target}, ${isCrate})" title="Set Target">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
                    </button>
                </td>
            </tr>`;
            
            let breakdownHtml = `<div style="padding: 10px 10px 10px 20px; display: flex; flex-direction: column; gap: 4px;">`;
            let sortedLocations = [...item.locations].sort((a, b) => b.qty - a.qty);
            sortedLocations.forEach(loc => {
                let safeSpName = UIManager.escapeHtml(loc.spName).replace(/'/g, "\\'");
                
                let qtyDisplay = loc.qty.toLocaleString();
                if (loc.target > 0) {
                    let locStatusClass = loc.qty >= loc.target ? 'goal-met' : loc.qty >= loc.target * 0.5 ? 'goal-halfway' : 'goal-under';
                    qtyDisplay = `<span class="goal-text ${locStatusClass}">${loc.qty.toLocaleString()} / ${loc.target.toLocaleString()}</span>`;
                }

                breakdownHtml += `<div class="stockpile-row" style="padding: 8px 12px; border: 1px solid var(--panel-border); background: #222; border-radius: 2px; display: flex; justify-content: space-between; align-items: flex-start; cursor: pointer;" onmouseover="this.style.background='#2a2a2a'" onmouseout="this.style.background='#222'" onclick="GlobalInventoryManager.copyStockpileName('${safeSpName}')" title="Click to copy name">
                    <div style="display:flex; flex-direction:column; flex: 1;">
                        <span style="font-size: 13px; line-height: 1.2; color: white;">${UIManager.escapeHtml(loc.spName)} <span style="color:#64748b; font-size:11px;">(${UIManager.escapeHtml(loc.hex)})</span></span>
                    </div>
                    <span style="font-weight: 600; color: var(--accent);">${qtyDisplay}</span>
                </div>`;
            });
            breakdownHtml += `</div>`;

            html += `<tr style="display: none; background: #111;">
                <td colspan="4" style="padding: 0; border-top: 1px solid #333;">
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
            return s && (s.is_pinned || s.priority > 0 || parseInt(s.target) > 0 || parseInt(s.target_crates) > 0);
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
                      return UIManager.getDisplayName(a.name).localeCompare(UIManager.getDisplayName(b.name));
        });

        activeItems.forEach(item => {
            let s = State.globalItemSettings[item.name];
            let prio = GlobalInventoryManager.getEffectivePriority(item, s);

            let lowerName = item.name ? String(item.name).toLowerCase() : "";
            let isCrate = lowerName.endsWith('(crate)') || lowerName.endsWith('crate');
            let baseName = item.name;
            if (isCrate) {
                if (lowerName.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
                else if (lowerName.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
            }
            let cm = State.globalItemsConfig[item.name.toLowerCase()] || State.globalItemsConfig[baseName.toLowerCase()] || 1;
            let filterCratesOnly = document.getElementById('filterGlobalCratesOnly')?.checked || false;

            let displayQty = filterCratesOnly && !isCrate ? Math.floor(item.totalQty / cm) : item.totalQty;
            let target = s ? parseInt(s.target) || 0 : 0;
            
            let pClass = prio > 0 ? `priority-${prio}` : '';
            let rom = ["", "I", "II", "III", "IV", "V"][prio] || "";
            let dragAttr = enableDrag ? `draggable="true"` : ``;
            let borderStyle = prio > 0 ? `border: 1px solid var(--prio-${prio});` : '';
            let bgStyle = prio > 0 ? `background-color: var(--prio-${prio}-bg);` : '';
            
            let statusClass = target > 0 ? (displayQty >= target ? 'goal-met' : displayQty >= target * 0.5 ? 'goal-halfway' : 'goal-under') : '';
            let targetDisplay = target > 0 ? `<span class="goal-text ${statusClass}" style="margin-left: 8px; font-size: 14px;">/ ${target.toLocaleString()}</span>` : '';

            let iconHtml = UIManager.getItemIconHtml(item.name, 20);

            html += `<div class="global-item-row draggable-global-card" ${dragAttr} data-name="${UIManager.escapeHtml(item.name)}" style="padding: 10px 14px; border-bottom: 1px solid var(--panel-border); background: ${prio > 0 ? `var(--prio-${prio}-bg)` : 'transparent'}; border-left: ${prio > 0 ? `3px solid var(--prio-${prio})` : 'none'};">
                <details style="cursor: pointer; width: 100%;" name="globalAccordion" ontoggle="GlobalInventoryManager.handleAccordion(this)">
                    <summary style="display: flex; justify-content: space-between; align-items: center; list-style: none; outline: none; user-select: none;">
                        <div style="display:flex; flex-direction:column;">
                            <span style="font-weight: 500; font-size: 15px; color: white; display: flex; align-items: center;">
                                ${prio > 0 ? `<span class="priority-num ${pClass}" style="font-size:13px; margin-right: 8px;">${rom}</span>` : ''} 
                                ${iconHtml}${UIManager.escapeHtml(UIManager.getDisplayName(item.name))}
                            </span>
                        </div>
                        <div>
                            ${target > 0 
                                ? `<div class="${isCrate ? 'hover-tooltip' : ''}" style="${isCrate ? 'cursor:help;' : ''} display: inline-block;" ${isCrate ? `data-tooltip="${(displayQty * cm).toLocaleString()} / ${(target * cm).toLocaleString()} Total"` : ''}><span class="goal-text ${statusClass}" style="font-weight: 700; font-size: 15px;">${displayQty.toLocaleString()} / ${target.toLocaleString()}</span></div>` 
                                : `<div class="${isCrate ? 'hover-tooltip' : ''}" style="${isCrate ? 'cursor:help;' : ''} display: inline-block;" ${isCrate && displayQty > 0 ? `data-tooltip="${(displayQty * cm).toLocaleString()} Total"` : ''}><span style="font-weight: 700; color: white; font-size: 15px;">${displayQty.toLocaleString()}</span></div>`}
                        </div>
                    </summary>
                    <div style="padding: 10px 0 5px 20px; display: flex; flex-direction: column; gap: 4px;">`;
            
            let sortedLocations = [...item.locations].sort((a, b) => b.qty - a.qty);
            sortedLocations.forEach(loc => {
                let safeSpName = UIManager.escapeHtml(loc.spName).replace(/'/g, "\\'");
                
                let qtyDisplay = loc.qty.toLocaleString();
                if (loc.target > 0) {
                    let locStatusClass = loc.qty >= loc.target ? 'goal-met' : loc.qty >= loc.target * 0.5 ? 'goal-halfway' : 'goal-under';
                    qtyDisplay = `<span class="goal-text ${locStatusClass}">${loc.qty.toLocaleString()} / ${loc.target.toLocaleString()}</span>`;
                }

                html += `<div class="stockpile-row" style="padding: 8px 12px; border: 1px solid var(--panel-border); background: #222; border-radius: 2px; display: flex; justify-content: space-between; align-items: flex-start; cursor: pointer;" onmouseover="this.style.background='#2a2a2a'" onmouseout="this.style.background='#222'" onclick="GlobalInventoryManager.copyStockpileName('${safeSpName}')" title="Click to copy name">
                    <div style="display:flex; flex-direction:column; flex: 1;">
                        <span style="font-size: 13px; line-height: 1.2; color: white;">${UIManager.escapeHtml(loc.spName)} <span style="color:#64748b; font-size:11px;">(${UIManager.escapeHtml(loc.hex)})</span></span>
                    </div>
                    <span style="font-weight: 600; color: var(--accent);">${qtyDisplay}</span>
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

        const codename = UIManager.getCodename(itemName);
        if (!codename) {
            UIManager.showToast("Could not find item config.", "error");
            return;
        }

        if (!State.globalItemSettings[itemName]) {
            State.globalItemSettings[itemName] = { is_pinned: false, priority: 0, target: 0, is_dynamic: true };
        }

        // Toggle the requested field
        let newVal = !State.globalItemSettings[itemName][settingField];
        State.globalItemSettings[itemName][settingField] = newVal;
        
        let currentState = State.globalItemSettings[itemName];

        this.renderAll();

        let req = supabaseClient.from('item_settings').upsert({ 
            codename: codename, 
            is_pinned: currentState.is_pinned, 
            priority: currentState.priority || 0,
            target: currentState.target || 0,
            is_dynamic: currentState.is_dynamic !== false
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

        const codename = UIManager.getCodename(itemName);
        if (!codename) {
            UIManager.showToast("Could not find item config.", "error");
            return;
        }

        if (!State.globalItemSettings[itemName]) {
            State.globalItemSettings[itemName] = { is_pinned: false, priority: 0, target: 0, is_dynamic: true };
        }
        
        State.globalItemSettings[itemName].priority = numericPrio;
        State.globalItemSettings[itemName].is_dynamic = isDynamic;
        let currentState = State.globalItemSettings[itemName];

        this.renderAll();

        const { error } = await supabaseClient.from('item_settings').upsert({
            codename: codename,
            is_pinned: currentState.is_pinned,
            priority: currentState.priority,
            target: currentState.target || 0,
            is_dynamic: currentState.is_dynamic
        });

        if (error) {
            UIManager.showToast("Failed to save priority", "error");
        } else {
            UIManager.showToast(isDynamic ? `Set ${UIManager.getDisplayName(itemName)} to Auto Dynamic Priority.` : `Set ${UIManager.getDisplayName(itemName)} to Priority ${numericPrio}.`, "success");
        }
    };

    static actionSetTarget(event, itemName, currentTarget, isCrateTarget = false) {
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
            <button class="btn btn-primary" style="padding:4px 8px; font-size:12px;" onclick="GlobalInventoryManager.commitTarget('${UIManager.escapeHtml(itemName).replace(/'/g, "\\'")}', document.getElementById('inlineTargetInput').value, ${isCrateTarget})">✓</button>
        `;
        td.appendChild(popover);
        
        const inputEl = document.getElementById('inlineTargetInput');
        inputEl.focus();
        inputEl.select();
        inputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                GlobalInventoryManager.commitTarget(itemName, e.target.value, isCrateTarget);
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

    static async commitTarget(itemName, targetValue, isCrateTarget = false) {
        document.querySelectorAll('.inline-popover').forEach(el => el.remove());
        let inputTargetVal = parseInt(targetValue);
        if (isNaN(inputTargetVal) || inputTargetVal < 0) {
            UIManager.showToast("Invalid target.", "error");
            return;
        }

        const codename = UIManager.getCodename(itemName);
        if (!codename) {
            UIManager.showToast("Could not find item config.", "error");
            return;
        }

        let target = inputTargetVal;

        if (!State.globalItemSettings[itemName]) {
            State.globalItemSettings[itemName] = { is_pinned: false, priority: 0, target: 0, is_dynamic: true };
        }

        State.globalItemSettings[itemName].target = target;
        if (target > 0) {
            State.globalItemSettings[itemName].is_pinned = true;
        }
        let currentState = State.globalItemSettings[itemName];

        this.renderAll();

        const { error } = await supabaseClient.from('item_settings').upsert({ 
            codename: codename, 
            is_pinned: currentState.is_pinned, 
            priority: currentState.priority || 0,
            target: target,
            is_dynamic: currentState.is_dynamic !== false
        });

        if (error) {
            UIManager.showToast("Failed to save target: " + error.message, "error");
        } else {
            UIManager.showToast(`Target updated for ${UIManager.getDisplayName(itemName)}.`, "success");
        }
    };

    static renderAll() {
        let dpToggle = document.getElementById('toggleDynamicPriority');
        if (dpToggle) dpToggle.checked = State.globalSettings['dynamic_priority'] === 'true';

        this.renderGlobalTable();
        this.renderPinnedItems();
    }
}
