import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';
import { Settings } from '../core/Settings.js';

export class InventoryManager {
    static currentSort = { column: 'crates', direction: 'desc' };
    static markedMissingItems = new Set();
    static hasShownTargetToast = false;
    static showCrates = false;
    static currentCategoryFilter = 'All';

    static setCategoryFilter(filterId, stockpileId) {
        this.currentCategoryFilter = filterId;
        let sp = State.globalStockpiles.find(s => s.id === stockpileId);
        if (sp) this.openInventory(stockpileId, sp.name, sp.type);
    }

    static aggregateInventory(rawInv) {
        let itemMap = {};
        rawInv.forEach(item => {
            let originalQty = parseInt(item.qty) || 0;
            let qty = originalQty;
            let isCrate = false;
            let itemName = item.name ? String(item.name).trim() : "Unknown Item";
            
            let baseName = itemName;
            let lower = baseName.toLowerCase();
            if (lower.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
            else if (lower.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
            if (baseName !== itemName && baseName.length > 0) {
                isCrate = true;
            }
            
            if (!itemMap[itemName]) {
                itemMap[itemName] = { name: itemName, qty: 0, individualQty: 0, cratedQty: 0, target: parseInt(item.target) || 0, target_crates: parseInt(item.target_crates) || 0, _isNewMarked: item._isNewMarked };
            }
            
            itemMap[itemName].qty += qty;
            if (isCrate) itemMap[itemName].cratedQty += originalQty;
            else itemMap[itemName].individualQty += originalQty;
            if (parseInt(item.target) > 0) itemMap[itemName].target = parseInt(item.target);
            if (parseInt(item.target_crates) > 0) itemMap[itemName].target_crates = parseInt(item.target_crates);
            if (item._isNewMarked) itemMap[itemName]._isNewMarked = true;
        });
        return Object.values(itemMap);
    }

    static openInventory(id, name, type) {
        const mod = document.getElementById('invModal');
        if (!mod) return;
        mod.style.display = "flex"; 
        State.setModalInfo(id, name, type);

        const headerActions = document.getElementById('modalHeaderActions');
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
        let isUserOrHigher = hasManagerAccess || State.globalUserRole === 'user';
        
        let pinBtn = hasManagerAccess 
            ? `<button class="btn-icon" onclick="actionTogglePinnedFromModal(event)" title="Toggle Pin"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-pin"><line x1="12" x2="12" y1="17" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 11.2V6a3 3 0 0 0-6 0v5.2a2 2 0 0 1-1.11 1.35l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg></button>` 
            : '';
        
        let titleHtml = hasManagerAccess 
            ? `<span class="editable-title" onclick="actionRenameFromModal(event)" title="Click to rename">${UIManager.escapeHtml(name)}</span>`
            : `<span>${UIManager.escapeHtml(name)}</span>`;
            
        let canDelete = hasManagerAccess;

        let copyScodeBtn = isUserOrHigher
            ? `<button class="btn-icon" onclick="actionCopyScodeFromModal(event)" title="Copy Scode"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-clipboard"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg></button>`
            : '';
            
        let managerSettingsMenu = '';
        if (hasManagerAccess) {
            let sp = State.globalStockpiles.find(s => s.id === id);
            let isHidden = sp ? !!sp.hidden : false;
            
            let deleteBtnHtml = '';
            if (canDelete) {
                deleteBtnHtml = `<button class="btn-icon" style="color: #fca5a5;" title="Delete Stockpile" onclick="actionDeleteStockpileFromModal(event)"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-trash-2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg></button>`;
            }

            let hiddenIcon = isHidden ? '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-eye-off"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>' : '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-eye"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
            let hiddenTitle = isHidden ? 'Make Public' : 'Restrict to Managers';

            managerSettingsMenu = `
                <div style="display: flex; align-items: center; gap: 8px;">
                    <button class="btn-icon" onclick="toggleManagerMenu()" title="Manager Settings"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-settings"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg></button>
                    <div id="managerMenuDropdown" style="display:none; align-items:center; gap:8px;">
                        <button class="btn-icon" style="color: var(--accent);" title="Edit SCode" onclick="actionEditScodeFromModal(event)"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-edit"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                        <button class="btn-icon" title="${hiddenTitle}" onclick="actionToggleHiddenFromModal(event)" id="modalHiddenToggleBtn">${hiddenIcon}</button>
                        <button class="btn-icon" title="ButtonButton"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-plus"><path d="M5 12h14"/><path d="M12 5v14"/></svg></button>
                        ${deleteBtnHtml}
                    </div>
                </div>
            `;
        }

        let uploaderSubtext = '';
        let spObj = State.globalStockpiles.find(s => s.id === id);
        if (spObj && spObj.uploader) {
            let initialUploader = State.globalUsersMap[spObj.uploader];
            if (initialUploader) {
                let tooltipAvatar = initialUploader.avatar_url 
                    ? `<img src='${UIManager.escapeHtml(initialUploader.avatar_url)}' style='width:14px; height:14px; border-radius:50%; margin-right:4px; vertical-align:middle;'>`
                    : ``;
                uploaderSubtext = `<div style="font-size: 11px; color: var(--text-secondary); margin-top: 4px; display:flex; align-items:center;">
                    Uploaded by: <span style="margin-left: 4px; display:flex; align-items:center; color: var(--text-primary);">${tooltipAvatar} ${UIManager.escapeHtml(initialUploader.name)}</span>
                </div>`;
            }
        }

        headerActions.style.flexDirection = 'column';
        headerActions.style.alignItems = 'flex-start';
        headerActions.style.gap = '8px';

        headerActions.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; width:100%; flex-wrap:wrap;">
                ${pinBtn}
                ${copyScodeBtn}
                ${managerSettingsMenu}
            </div>
            <div style="display:flex; flex-direction:column; margin-left: 5px;">
                <h3 style="margin:0; font-weight:600;">${titleHtml} Contents</h3>
                ${uploaderSubtext}
            </div>
        `;

        const massTargetBtnContainer = document.getElementById('massTargetBtnContainer');
        if (massTargetBtnContainer) {
            massTargetBtnContainer.style.display = hasManagerAccess ? 'flex' : 'none';
        }
        
        const inv = InventoryManager.aggregateInventory(State.globalInventories[id] || []);
        let html = '';
        let visibleCount = 0;
        
        let extendFilter = Settings.get('extend_filter_to_modal');
        let searchTerm = "";
        if (extendFilter) {
            let sp = State.globalStockpiles.find(s => s.id === id);
            if (sp) {
                let inputId = sp.is_facility ? 'searchFacilityItem' : 'searchItem';
                let el = document.getElementById(inputId);
                if (el) searchTerm = el.value.toLowerCase();
            }
        }
        
        let sortedInv = [...inv].sort((a, b) => {
            let valA, valB;
            switch(this.currentSort.column) {
                case 'name':
                    let aPrio = State.globalItemSettings[a.name]?.priority || 0;
                    let bPrio = State.globalItemSettings[b.name]?.priority || 0;
                    let sortAPrio = aPrio === 0 ? 99 : aPrio;
                    let sortBPrio = bPrio === 0 ? 99 : bPrio;
                    if (sortAPrio !== sortBPrio) return (sortAPrio - sortBPrio) * (this.currentSort.direction === 'asc' ? 1 : -1);
                    valA = String(a.name).toLowerCase();
                    valB = String(b.name).toLowerCase();
                    break;
                case 'quantity':
                    valA = parseInt(a.qty) || 0;
                    valB = parseInt(b.qty) || 0;
                    break;
                case 'crates':
                    valA = parseInt(a.cratedQty) || 0;
                    valB = parseInt(b.cratedQty) || 0;
                    break;
                case 'target':
                    valA = parseInt(a.target_crates) || 0;
                    valB = parseInt(b.target_crates) || 0;
                    break;
            }
            if (valA < valB) return this.currentSort.direction === 'asc' ? -1 : 1;
            if (valA > valB) return this.currentSort.direction === 'asc' ? 1 : -1;
            return 0;
        });

        const filters = [
            { id: 'All', icon: 'IconFilterAll.png', match: ['All'], tooltip: 'All' },
            { id: 'SmallWeapons', icon: 'IconFilterSmallWeapons.png', match: ['SmallArms'], tooltip: 'Small Arms' },
            { id: 'HeavyWeapons', icon: 'IconFilterHeavyWeapons.png', match: ['HeavyArms'], tooltip: 'Heavy Arms' },
            { id: 'HeavyAmmunition', icon: 'IconFilterHeavyAmmunition.png', match: ['HeavyAmmo'], tooltip: 'Heavy Ammunition' },
            { id: 'Utility', icon: 'IconFilterUtility.png', match: ['Utility'], tooltip: 'Utility' },
            { id: 'Medical', icon: 'IconFilterMedical.png', match: ['Medical'], tooltip: 'Medical' },
            { id: 'Resource', icon: 'IconFilterResource.png', match: ['Resource', 'Supplies'], tooltip: 'Resources & Supplies' },
            { id: 'Uniforms', icon: 'IconFilterUniforms.png', match: ['Uniforms'], tooltip: 'Uniforms' },
            { id: 'Vehicles', icon: 'IconFilterVehicle.png', match: ['Vehicle'], tooltip: 'Vehicles' },
            { id: 'Shippables', icon: 'IconFilterShippables.png', match: ['Shippables'], tooltip: 'Shippables' },
            { id: 'Aircraft', icon: 'IconFilterAircraft.png', match: ['Parts'], tooltip: 'Aircraft & Parts' }
        ];


        let sortHtml = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 5px; padding: 5px 10px; flex-wrap: wrap; gap: 6px;">
            <div style="display:flex; gap: 4px; flex-wrap: wrap; align-items:center;">`;
        filters.forEach(f => {
            let active = this.currentCategoryFilter === f.id;
            let opacity = active ? '1' : '0.4';
            sortHtml += `<button class="btn-icon" onclick="InventoryManager.setCategoryFilter('${f.id}', '${id}')" title="${f.tooltip}">
                <img src="source/filter_menu/${f.icon}" style="width: 16px; height: 16px; opacity: ${opacity}; display:block;" />
            </button>`;
        });
        sortHtml += `</div>
            <button class="btn-icon" onclick="InventoryManager.toggleShowCrates('${id}')" title="Show Crates Only">
                <img src="source/IconFilterCrates.png" style="width: 16px; height: 16px; opacity: ${this.showCrates ? '1' : '0.4'}; display:block;" />
            </button>
        </div>
        <table style="width: 100%; border-collapse: collapse;">
            <thead>
                <tr>
                    <th onclick="InventoryManager.actionSort('${id}', 'name')" style="padding: 10px; text-align: left; border-bottom: 1px solid var(--panel-border); cursor: pointer;">
                        Name ${this.currentSort.column === 'name' ? (this.currentSort.direction === 'asc' ? '▲' : '▼') : ''}
                    </th>
                    <th onclick="InventoryManager.actionSort('${id}', 'quantity')" style="padding: 10px; text-align: right; border-bottom: 1px solid var(--panel-border); cursor: pointer; width: 120px;">
                        Quantity ${this.currentSort.column === 'quantity' ? (this.currentSort.direction === 'asc' ? '▲' : '▼') : ''}
                    </th>
                    <th onclick="InventoryManager.actionSort('${id}', 'target')" style="padding: 10px; text-align: right; border-bottom: 1px solid var(--panel-border); cursor: pointer; width: 120px;">
                        Target ${this.currentSort.column === 'target' ? (this.currentSort.direction === 'asc' ? '▲' : '▼') : ''}
                    </th>
                </tr>
            </thead>
        </table>`;
        document.getElementById('modalSortHeaders').innerHTML = sortHtml;

        html += `<table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
            <tbody>`;

        let currentMatchList = filters.find(f => f.id === this.currentCategoryFilter)?.match || [];

        sortedInv.forEach(item => {
            if (this.currentCategoryFilter !== 'All') {
                let baseNameLower = item.name.toLowerCase();
                if (baseNameLower.endsWith(" (crate)")) baseNameLower = baseNameLower.substring(0, baseNameLower.length - 8).trim();
                else if (baseNameLower.endsWith("(crate)")) baseNameLower = baseNameLower.substring(0, baseNameLower.length - 7).trim();
                else if (baseNameLower.endsWith("crate")) baseNameLower = baseNameLower.substring(0, baseNameLower.length - 5).trim();
                
                // Try codename key first, then display name key
                let cat = State.globalItemCategory[baseNameLower];
                if (!cat) {
                    // item.name might be a codename — try looking up display name then re-key
                    let displayName = (State.globalCodenameToName[baseNameLower] || '').toLowerCase();
                    if (displayName) cat = State.globalItemCategory[displayName];
                }
                if (!cat) cat = 'Unknown';
                if (!currentMatchList.includes(cat)) return;
            }

            let displayName = UIManager.getDisplayName(item.name);
            if (searchTerm !== "" && !displayName.toLowerCase().includes(searchTerm)) return;

            let baseName = item.name;
            let lower = baseName.toLowerCase();
            if (lower.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
            else if (lower.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
            
            let isCrate = baseName !== item.name;
            let cm = State.globalItemsConfig[item.name.toLowerCase()] || State.globalItemsConfig[baseName.toLowerCase()] || 1;

            if (this.showCrates && !isCrate && cm <= 1) return;

            let q = parseInt(item.qty) || 0;
            let tc = parseInt(item.target_crates) || 0;
            let ti = parseInt(item.target) || 0;
            
            let displayQty, displayTarget;
            let qtyTooltip = '';
            let hoverClass = '';

            if (this.showCrates) {
                // Crates Only mode: display everything as crates
                displayQty = isCrate ? q : Math.floor(q / cm);
                displayTarget = isCrate ? tc : Math.round(ti / cm);
                let totalQty = isCrate ? q * cm : q;
                let totalTarget = isCrate ? tc * cm : ti;
                qtyTooltip = `data-tooltip="${totalQty.toLocaleString()} Total${totalTarget > 0 ? ` / ${totalTarget.toLocaleString()} Target` : ''}"`;
                hoverClass = 'hover-tooltip';
            } else {
                // Normal mode: display as stored
                displayQty = q;
                displayTarget = isCrate ? tc : ti;
                
                if (isCrate) {
                    let totalQty = q * cm;
                    let totalTarget = tc * cm;
                    qtyTooltip = `data-tooltip="${totalQty.toLocaleString()} Total${totalTarget > 0 ? ` / ${totalTarget.toLocaleString()} Target` : ''}"`;
                    hoverClass = 'hover-tooltip';
                } else if (cm > 1) {
                    let totalCrates = Math.floor(q / cm);
                    let targetCrates = Math.round(ti / cm);
                    qtyTooltip = `data-tooltip="${totalCrates.toLocaleString()} Crates${targetCrates > 0 ? ` / ${targetCrates.toLocaleString()} Target` : ''}"`;
                    hoverClass = 'hover-tooltip';
                }
            }
            
            if (q === 0 && displayTarget === 0 && !item._isNewMarked) return;
            
            let warningHtml = '';
            if (q === 0 && displayTarget === 0 && item._isNewMarked) {
                warningHtml = `<span title="Not making changes to target will discard record" style="margin-left: 8px; font-size:14px; cursor:help;">⚠️</span>`;
            }
            
            visibleCount++;

            let statusClassTarget = '';
            if (displayTarget > 0) {
                statusClassTarget = displayQty >= displayTarget ? 'goal-met' : displayQty >= displayTarget * 0.5 ? 'goal-halfway' : 'goal-under';
            }
            
            let qtyDisplay = `<span class="inv-qty ${statusClassTarget} ${hoverClass}" style="color: white; cursor: ${hoverClass ? 'help' : 'default'}; border-bottom: ${hoverClass ? '1px dotted #94a3b8' : 'none'};" ${qtyTooltip}>${displayQty.toLocaleString()}</span>`;
            if (displayTarget > 0) {
                qtyDisplay = `<span class="goal-text ${statusClassTarget} ${hoverClass}" style="cursor: ${hoverClass ? 'help' : 'default'}; border-bottom: ${hoverClass ? '1px dotted #94a3b8' : 'none'};" ${qtyTooltip}>${displayQty.toLocaleString()} / ${displayTarget.toLocaleString()}</span>`;
            }
            
            let safeName = UIManager.escapeHtml(item.name);
            let safeNameArg = safeName.replace(/'/g, "\\'");
            let targetBtnHtml = '';
            if (hasManagerAccess) {
                targetBtnHtml = `<button class="btn-icon" onclick="InventoryManager.inlineEditTarget(this, '${id}', '${safeNameArg}', '${displayTarget}', ${this.showCrates || isCrate})" style="margin-left:12px; padding:4px 8px; font-size:11px;" title="Set Target"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22V12"/><path d="m16 17 2 2 4-4"/><path d="M21 11.127V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l1.32-.753"/><path d="M3.29 7 12 12l8.71-5"/><path d="m7.5 4.27 8.997 5.148"/></svg></button>`;
            }
            
            let iconHtml = UIManager.getItemIconHtml(item.name, 20);

            html += `<tr class="data-row" style="border-bottom: 1px solid #333;">
                <td style="padding: 10px;">
                    <div style="display:flex; flex-direction:column;">
                        <span style="font-weight: 500; font-size: 15px; color: white; display: flex; align-items: center;">
                            ${iconHtml}${UIManager.escapeHtml(UIManager.getDisplayName(item.name))}
                            ${warningHtml}
                        </span>
                    </div>
                </td>
                <td style="padding: 10px; text-align: right; width: 120px;">
                    ${qtyDisplay}
                </td>
                <td style="padding: 10px; text-align: right; width: 120px;">
                    ${targetBtnHtml}
                </td>
            </tr>`;
        });
        html += `</tbody></table>`;

        if (visibleCount === 0) {
            html = "<em style='color:#64748b;'>No items with quantity > 0 or active targets.</em>";
        }
        
        document.getElementById('modalBody').innerHTML = html;
    }

    static actionSort(stockpileId, column) {
        if (this.currentSort.column === column) {
            this.currentSort.direction = this.currentSort.direction === 'asc' ? 'desc' : 'asc';
        } else {
            this.currentSort.column = column;
            this.currentSort.direction = 'asc';
        }
        let sp = State.globalStockpiles.find(s => s.id === stockpileId);
        if (sp) this.openInventory(sp.id, sp.name, sp.type);
    }

    static inlineEditTarget(btn, id, itemName, currentTarget, isCrateTarget = false) {
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
        if (!hasManagerAccess) { UIManager.showToast("Action restricted.", "error"); return; }
        
        if (!this.hasShownTargetToast) {
            UIManager.showToast(`Set target (0 or empty to remove)`, "info");
            this.hasShownTargetToast = true;
        }
        
        btn.style.display = 'none';

        let input = document.createElement('input');
        input.type = 'number';
        input.min = '0';
        input.value = currentTarget && currentTarget !== "0" ? currentTarget : "";
        input.style.width = '60px';
        input.style.padding = '4px 6px';
        input.style.marginLeft = '12px';
        input.style.borderRadius = '4px';
        input.style.background = '#111';
        input.style.border = '1px solid var(--accent)';
        input.style.color = 'white';
        input.style.appearance = 'none';
        
        btn.parentNode.insertBefore(input, btn.nextSibling);
        input.focus();

        let saved = false;
        const saveInline = async () => {
            if (saved) return;
            saved = true;
            let targetValue = input.value || "0";
            if (!State.globalInventories[id]) State.globalInventories[id] = [];
            
            let invItem = State.globalInventories[id].find(i => i.name === itemName);
            if (invItem) { 
                if (isCrateTarget) invItem.target_crates = targetValue;
                else invItem.target = targetValue;
            } else { 
                let newObj = { name: itemName, qty: "0", target: "0", target_crates: "0" };
                if (isCrateTarget) newObj.target_crates = targetValue;
                else newObj.target = targetValue;
                State.globalInventories[id].push(newObj);
            }
            
            // Render locally
            this.openInventory(State.currentModalId, State.currentModalName, State.currentModalType);
        };

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') saveInline();
            if (e.key === 'Escape') {
                input.remove();
                btn.style.display = 'inline-flex';
                saved = true; // prevent blur trigger
            }
        });
        input.addEventListener('blur', () => saveInline());
    }

    static openTargetManager() {
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
        if (!hasManagerAccess) { UIManager.showToast("Action restricted.", "error"); return; }
        if (!State.currentModalId || !State.currentModalType) return;
        
        this.markedMissingItems.clear();
        let templateItems = State.globalTemplates[State.currentModalType] || [];
        let validItemsSet = new Set([...templateItems, ...Array.from(State.globalValidItems[State.currentModalType] || [])]);
        let allValidItems = Array.from(validItemsSet);
        let currentInv = State.globalInventories[State.currentModalId] || [];
        
        let missingItems = allValidItems.filter(vItem => {
            let existing = currentInv.find(i => i.name === vItem);
            if (!existing) return true;
            let eq = parseInt(existing.qty) || 0;
            let et = parseInt(existing.target) || 0;
            let etc = parseInt(existing.target_crates) || 0;
            return eq === 0 && et === 0 && etc === 0 && !existing._isNewMarked;
        });
        
        this.renderTargetList(missingItems);
        document.getElementById('targetModal').style.display = 'flex';
    }

    static renderTargetList(itemsToRender) {
        let html = '';
        if(itemsToRender.length === 0) {
            html = "<em style='color:#64748b;'>All known items are already tracked in this stockpile!</em>";
        } else {
            itemsToRender.forEach((item, index) => {
                let dispName = UIManager.getDisplayName(item);
                let escapedItem = UIManager.escapeHtml(item);
                let escapedItemArg = escapedItem.replace(/'/g, "\\'");
                let escapedDisp = UIManager.escapeHtml(dispName);
                html += `<div class="target-row target-manager-item" data-name="${escapedItem}" data-display="${escapedDisp}">
                    <span>${escapedDisp}</span>
                    <button class="btn-icon" onclick="toggleMarkMissingItem(this, '${escapedItemArg}')" style="font-size:18px; color:var(--accent);">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/></svg>
                    </button>
                </div>`;
            });
        }
        document.getElementById('targetList').innerHTML = html;
    }

    static toggleMarkMissingItem(btn, itemName) {
        if (this.markedMissingItems.has(itemName)) {
            this.markedMissingItems.delete(itemName);
            btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/></svg>';
            btn.style.color = 'var(--accent)';
        } else {
            this.markedMissingItems.add(itemName);
            btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
            btn.style.color = 'var(--success)';
        }
    }

    static filterTargetList() {
        const search = document.getElementById('targetSearch').value.toLowerCase();
        const rows = document.querySelectorAll('.target-manager-item');
        rows.forEach(row => {
            let name = row.getAttribute('data-name').toLowerCase();
            let disp = row.getAttribute('data-display')?.toLowerCase() || "";
            if(name.includes(search) || disp.includes(search)) row.style.display = 'flex';
            else row.style.display = 'none';
        });
    }

    static applyMarkedTargets() {
        if (!State.globalInventories[State.currentModalId]) State.globalInventories[State.currentModalId] = [];
        
        this.markedMissingItems.forEach(itemName => {
            let existingItem = State.globalInventories[State.currentModalId].find(i => i.name === itemName);
            if (!existingItem) {
                State.globalInventories[State.currentModalId].push({ name: itemName, qty: "0", target: "0", target_crates: "0", _isNewMarked: true });
            } else {
                existingItem._isNewMarked = true;
            }
        });
        
        this.markedMissingItems.clear();
        document.getElementById('targetModal').style.display = 'none';
        document.getElementById('targetSearch').value = '';
        
        // Refresh Main Modal Locally
        this.openInventory(State.currentModalId, State.currentModalName, State.currentModalType);
    }

    static async commitTargetsToDatabase() {
        if (!State.currentModalId) return;
        
        let hasActiveTarget = false;
        
        if (State.globalInventories[State.currentModalId]) {
            State.globalInventories[State.currentModalId] = State.globalInventories[State.currentModalId].filter(i => {
                let q = parseInt(i.qty) || 0;
                let t = parseInt(i.target) || 0;
                let tc = parseInt(i.target_crates) || 0;
                if (t > 0 || tc > 0) hasActiveTarget = true;
                return q > 0 || t > 0 || tc > 0 || i._isNewMarked;
            });
        }
        
        let sp = State.globalStockpiles.find(s => s.id === State.currentModalId);
        let updatePayload = { inventory: State.globalInventories[State.currentModalId] };
        let autoPinned = false;
        
        if (hasActiveTarget && sp && !sp.pinned) {
            updatePayload.pinned = true;
            sp.pinned = true; // Update local state eagerly
            autoPinned = true;
        }

        const { error } = await supabaseClient.from('stockpiles').update(updatePayload).eq('id', State.currentModalId);
        if (error) {
            UIManager.showToast(error.message, "error");
        } else {
            UIManager.showToast(autoPinned ? "Targets saved & stockpile pinned!" : "Targets successfully saved!", "success");
            DatabaseManager.fetchDatabase();
        }
    }
    static toggleShowCrates(id) {
        let toggle = document.getElementById('modalShowCratesToggle');
        if (toggle) {
            this.showCrates = toggle.checked;
            let sp = State.globalStockpiles.find(s => s.id === id);
            if (sp) this.openInventory(id, sp.name, sp.type);
        }
    }
}
