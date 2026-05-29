import { State } from '../core/State.js';
import { Settings } from '../core/Settings.js';
import { UIManager } from './UIManager.js';
import { DragDropManager } from './DragDropManager.js';
// We need InventoryManager for openInventory, we will inject it or import it later.
// To avoid circular dependencies, we can dispatch events or expose a global, 
// or import it if there are no circular dependencies.
import { InventoryManager } from '../features/InventoryManager.js';

export class DashboardManager {
    static currentSort = {
        tableBody: { column: 'date', direction: 'desc' },
        facilityTableBody: { column: 'date', direction: 'desc' }
    };
    
    static populateTable(data, targetBodyId = 'tableBody') {
        const tbody = document.getElementById(targetBodyId);
        if (!tbody) return;
        tbody.innerHTML = '';

        if (data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding:30px; color:#64748b;">No items found.</td></tr>`;
            return;
        }

        data.forEach(sp => {
            let displayName = sp.display_name || sp.name;
            let nameHtml = displayName.toUpperCase() === 'PUBLIC' ? `<span class="public-badge">PUBLIC</span>` : UIManager.escapeHtml(displayName);
            if (sp.pinned) nameHtml = `<span style="color:#f59e0b; font-size: 14px;">📌</span> ` + nameHtml;

            let coordDataAttr = sp.coords ? `data-coords="${UIManager.escapeHtml(sp.coords)}"` : '';
            let displayHtml = `<span class="name-cell" ${coordDataAttr}>${nameHtml}</span>`;

            let dateObj = new Date(sp.last_modified);
            let dateStr = isNaN(dateObj) ? "Unknown" : dateObj.toLocaleString();
            let uploaderStr = "Unknown";
            let avatarHtml = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="margin-right:4px;"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>`;
            if (sp.updated_by) {
                let updatedByUser = State.globalUsersMap[sp.updated_by];
                if (updatedByUser) {
                    uploaderStr = updatedByUser.name || "Unknown";
                    if (updatedByUser.avatar_url) {
                        avatarHtml = `<img src="${UIManager.escapeHtml(updatedByUser.avatar_url)}" style="width:16px; height:16px; border-radius:50%; margin-right:4px; vertical-align:middle;">`;
                    }
                }
            }

            let rowClass = sp.pinned ? "data-row pinned-row" : "data-row";

            let row = document.createElement('tr');
            row.className = rowClass;
            row.onclick = () => InventoryManager.openInventory(sp.id, displayName, sp.type);
            
            row.innerHTML = `
                <td style="width: 16%;">${UIManager.escapeHtml(sp.hex)}</td>
                <td style="width: 16%;">${UIManager.escapeHtml(sp.poi)}</td>
                <td style="width: 16%;">${UIManager.escapeHtml(sp.type)}</td>
                <td style="width: 20%;">${displayHtml}</td>
                <td style="width: 16%;"><span style="background:#222; color:var(--text-secondary); border:1px solid var(--panel-border); padding:4px 8px; border-radius:2px; font-size:12px; font-weight:600; display:inline-flex; align-items:center;">${avatarHtml}${UIManager.escapeHtml(uploaderStr)}</span></td>
                <td style="width: 16%;">${dateStr}</td>
            `;
            tbody.appendChild(row);
        });
    }

    static applyFilters() {
        const hexEl = document.getElementById('searchHex');
        if(!hexEl) return;
        const hex = hexEl.value.toLowerCase();
        const poi = document.getElementById('searchPOI').value.toLowerCase();
        const name = document.getElementById('searchName').value.toLowerCase();
        const itemSearchEl = document.getElementById('searchItem');
        const itemSearch = itemSearchEl ? itemSearchEl.value.toLowerCase() : "";

        let filteredNormal = State.globalStockpiles.filter(sp => {
            if (sp.is_facility) return false;
            if (!sp.hex.toLowerCase().includes(hex)) return false;
            if (!sp.poi.toLowerCase().includes(poi)) return false;
            if (!(sp.name.toLowerCase().includes(name) || (sp.display_name && sp.display_name.toLowerCase().includes(name)))) return false;
            
            if (itemSearch !== "") {
                const inv = State.globalInventories[sp.id] || [];
                const hasItem = inv.some(i => UIManager.getDisplayName(i.name).toLowerCase().includes(itemSearch) && parseInt(i.qty) > 0);
                if (!hasItem) return false;
            }
            return true;
        });

        filteredNormal = this.applySort(filteredNormal, 'tableBody');
        this.populateTable(filteredNormal, 'tableBody');
        this.updateSortIcons('tableBody');

        const fHexEl = document.getElementById('searchFacilityHex');
        if (fHexEl) {
            const fHex = fHexEl.value.toLowerCase();
            const fPoi = document.getElementById('searchFacilityPOI').value.toLowerCase();
            const fName = document.getElementById('searchFacilityName').value.toLowerCase();
            const fItemSearchEl = document.getElementById('searchFacilityItem');
            const fItemSearch = fItemSearchEl ? fItemSearchEl.value.toLowerCase() : "";

            let filteredFacility = State.globalStockpiles.filter(sp => {
                if (!sp.is_facility) return false;
                if (!sp.hex.toLowerCase().includes(fHex)) return false;
                if (!sp.poi.toLowerCase().includes(fPoi)) return false;
                if (!(sp.name.toLowerCase().includes(fName) || (sp.display_name && sp.display_name.toLowerCase().includes(fName)))) return false;
                
                if (fItemSearch !== "") {
                    const inv = State.globalInventories[sp.id] || [];
                    const hasItem = inv.some(i => UIManager.getDisplayName(i.name).toLowerCase().includes(fItemSearch) && parseInt(i.qty) > 0);
                    if (!hasItem) return false;
                }
                return true;
            });
            
            filteredFacility = this.applySort(filteredFacility, 'facilityTableBody');
            this.populateTable(filteredFacility, 'facilityTableBody');
            this.updateSortIcons('facilityTableBody');
        }
        this.populateGoals();
    }

    static actionSort(targetBodyId, column) {
        let current = this.currentSort[targetBodyId];
        if (current.column === column) {
            current.direction = current.direction === 'asc' ? 'desc' : 'asc';
        } else {
            current.column = column;
            current.direction = 'asc';
        }
        this.applyFilters();
    }

    static applySort(data, targetBodyId) {
        let sortConfig = this.currentSort[targetBodyId];
        if (!sortConfig) return data;
        
        return data.sort((a, b) => {
            let valA, valB;
            switch(sortConfig.column) {
                case 'hex':
                    valA = a.hex.toLowerCase(); valB = b.hex.toLowerCase(); break;
                case 'poi':
                    valA = a.poi.toLowerCase(); valB = b.poi.toLowerCase(); break;
                case 'type':
                    valA = a.type.toLowerCase(); valB = b.type.toLowerCase(); break;
                case 'name':
                    valA = (a.display_name || a.name).toLowerCase(); 
                    valB = (b.display_name || b.name).toLowerCase(); 
                    break;
                case 'uploader':
                    let nameA = a.updated_by && State.globalUsersMap[a.updated_by] ? State.globalUsersMap[a.updated_by].name : "";
                    let nameB = b.updated_by && State.globalUsersMap[b.updated_by] ? State.globalUsersMap[b.updated_by].name : "";
                    valA = nameA.toLowerCase(); 
                    valB = nameB.toLowerCase(); 
                    break;
                case 'date':
                    valA = new Date(a.last_modified).getTime() || 0; 
                    valB = new Date(b.last_modified).getTime() || 0; 
                    break;
                default: return 0;
            }
            
            if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
            if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }

    static updateSortIcons(targetBodyId) {
        const columns = ['hex', 'poi', 'type', 'name', 'uploader', 'date'];
        columns.forEach(col => {
            const iconEl = document.getElementById(`sort-${targetBodyId}-${col}`);
            if (iconEl) {
                if (this.currentSort[targetBodyId].column === col) {
                    iconEl.innerHTML = this.currentSort[targetBodyId].direction === 'asc' ? ' ▲' : ' ▼';
                } else {
                    iconEl.innerHTML = '';
                }
            }
        });
    }

    static renderAll() {
        this.populateGoals();
        this.applyFilters();
        
        // Render Global Inventory
        if (window.GlobalInventoryManager) {
            window.GlobalInventoryManager.computeGlobalInventory();
        }
        
        // Automatically re-render modal if it's currently open
        if (State.currentModalId && document.getElementById('invModal').style.display === 'flex') {
            let sp = State.globalStockpiles.find(s => s.id === State.currentModalId);
            if (sp) InventoryManager.openInventory(sp.id, sp.name, sp.type);
        }
    }

    static populateGoals() {
        const container = document.getElementById('goalsContainer');
        const section = document.getElementById('goalsSection');
        if (!container || !section) return;
        container.innerHTML = '';
        
        const hexEl = document.getElementById('searchHex');
        const searchHex = hexEl ? hexEl.value.toLowerCase() : "";
        const searchPOIEl = document.getElementById('searchPOI');
        const searchPOI = searchPOIEl ? searchPOIEl.value.toLowerCase() : "";
        const searchNameEl = document.getElementById('searchName');
        const searchName = searchNameEl ? searchNameEl.value.toLowerCase() : "";
        const searchItemEl = document.getElementById('searchItem');
        const searchItem = searchItemEl ? searchItemEl.value.toLowerCase() : "";

        let targetStockpiles = State.globalStockpiles.filter(sp => {
            if (!sp.pinned) return false;

            if (searchHex && !sp.hex.toLowerCase().includes(searchHex)) return false;
            if (searchPOI && !sp.poi.toLowerCase().includes(searchPOI)) return false;
            if (searchName && !(sp.name.toLowerCase().includes(searchName) || (sp.display_name && sp.display_name.toLowerCase().includes(searchName)))) return false;

            if (searchItem) {
                const inv = State.globalInventories[sp.id] || [];
                const hasSearchedItem = inv.some(i => UIManager.getDisplayName(i.name).toLowerCase().includes(searchItem));
                if (!hasSearchedItem) return false;
            }

            return true;
        });
        
        if (targetStockpiles.length === 0) {
            section.style.display = 'none';
            return;
        }
        
        section.style.display = 'block';

        const renderCard = (sp, hexSafe) => {
            let inv = InventoryManager.aggregateInventory(State.globalInventories[sp.id] || []);
            
            // Show ALL items, sorted: items with targets first (by target desc), then by qty desc
            let allItems = inv.filter(i => parseInt(i.qty) > 0 || parseInt(i.target) > 0 || parseInt(i.target_crates) > 0);
                   allItems.sort((a, b) => {
                let aBaseName = a.name.toLowerCase().endsWith('(crate)') ? a.name.slice(0, -7).trim() : a.name.toLowerCase().endsWith('crate') ? a.name.slice(0, -5).trim() : a.name;
                let bBaseName = b.name.toLowerCase().endsWith('(crate)') ? b.name.slice(0, -7).trim() : b.name.toLowerCase().endsWith('crate') ? b.name.slice(0, -5).trim() : b.name;
                let aIsCrate = aBaseName !== a.name;
                let bIsCrate = bBaseName !== b.name;
                let aCm = State.globalItemsConfig[a.name.toLowerCase()] || State.globalItemsConfig[aBaseName.toLowerCase()] || 1;
                let bCm = State.globalItemsConfig[b.name.toLowerCase()] || State.globalItemsConfig[bBaseName.toLowerCase()] || 1;
                
                let aTarget = aIsCrate ? (parseInt(a.target_crates) || 0) * aCm : (parseInt(a.target) || 0);
                let bTarget = bIsCrate ? (parseInt(b.target_crates) || 0) * bCm : (parseInt(b.target) || 0);
                
                // Targets first
                if ((aTarget > 0) !== (bTarget > 0)) return bTarget > 0 ? 1 : -1;
                // Both have targets: sort by target desc
                if (aTarget > 0 && bTarget > 0 && aTarget !== bTarget) return bTarget - aTarget;
                
                // Then by qty desc
                let aQty = aIsCrate ? (parseInt(a.qty) || 0) * aCm : (parseInt(a.qty) || 0);
                let bQty = bIsCrate ? (parseInt(b.qty) || 0) * bCm : (parseInt(b.qty) || 0);
                return bQty - aQty;
            });
            
            let cardClass = sp.is_facility ? "goal-card goal-card-facility" : "goal-card";
            let enableDrag = Settings.get('enable_reordering');
            let dragAttr = enableDrag ? `draggable="true"` : ``;
            let displayName = UIManager.escapeHtml(sp.display_name || sp.name);
            let pinIconColor = sp.is_facility ? 'var(--success)' : '#f59e0b';
            
            let cardHtml = `<div class="${cardClass} draggable-card" ${dragAttr} data-type="card" data-id="${sp.id}" data-parent-hex="${hexSafe}">
                <h3><span style="color:${pinIconColor}; margin-right:5px;">📌</span> ${displayName} <span style="font-size:12px; color:#64748b; margin-left:5px;">(${UIManager.escapeHtml(sp.poi)})</span></h3>`;
            
            allItems.forEach(item => {
                let q = parseInt(item.qty) || 0;
                
                let baseName = item.name;
                let lower = baseName.toLowerCase();
                if (lower.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
                else if (lower.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
                let isCrate = baseName !== item.name;
                let cm = State.globalItemsConfig[item.name.toLowerCase()] || State.globalItemsConfig[baseName.toLowerCase()] || 1;
                
                let tc = parseInt(item.target_crates) || 0;
                let ti = parseInt(item.target) || 0;
                
                let displayQty = q;
                let displayTarget = isCrate ? tc : ti;
                
                let statusClass = displayTarget > 0 ? (displayQty >= displayTarget ? 'goal-met' : displayQty >= displayTarget * 0.5 ? 'goal-halfway' : 'goal-under') : '';
                let iconHtml = UIManager.getItemIconHtml(item.name, 16);

                let tooltipContent = '';
                if (isCrate) {
                    let totalQty = q * cm;
                    let totalTarget = tc * cm;
                    if (totalTarget > 0) {
                        tooltipContent = `data-tooltip="${totalQty.toLocaleString()} / ${totalTarget.toLocaleString()} Total"`;
                    } else if (totalQty > 0) {
                        tooltipContent = `data-tooltip="${totalQty.toLocaleString()} Total"`;
                    }
                } else if (cm > 1) {
                    let totalCrates = Math.floor(q / cm);
                    let targetCrates = Math.round(ti / cm);
                    if (targetCrates > 0) {
                        tooltipContent = `data-tooltip="${totalCrates.toLocaleString()} / ${targetCrates.toLocaleString()} Crates"`;
                    } else if (totalCrates > 0) {
                        tooltipContent = `data-tooltip="${totalCrates.toLocaleString()} Crates"`;
                    }
                }

                let qtyHtml = displayTarget > 0
                    ? `<span class="goal-text ${statusClass}">${displayQty.toLocaleString()} / ${displayTarget.toLocaleString()}</span>`
                    : `<span style="color: white; font-weight: 600;">${displayQty.toLocaleString()}</span>`;

                cardHtml += `<div class="goal-item">
                    <div style="display:flex; flex-direction:column; flex:1;">
                        <span style="color: white; display:flex; align-items:center;">
                            ${iconHtml}${UIManager.escapeHtml(UIManager.getDisplayName(item.name))}
                        </span>
                    </div>
                    <div class="${isCrate ? 'hover-tooltip' : ''}" style="display:flex; flex-direction:column; align-items:flex-end; ${isCrate ? 'cursor:help;' : ''}" ${tooltipContent}>
                        ${qtyHtml}
                    </div>
                </div>`;
            });
            cardHtml += `</div>`;
            return cardHtml;
        };

        if (Settings.get('group_hex')) {
            container.style.display = 'block';
            let hexGroups = {};
            targetStockpiles.forEach(sp => {
                let hexKey = sp.is_facility ? "Facility" : sp.hex;
                if (!hexGroups[hexKey]) hexGroups[hexKey] = [];
                hexGroups[hexKey].push(sp);
            });
            
            let sortedHexes = Object.keys(hexGroups).filter(h => h !== "Facility");
            let hexOrder = Settings.get('hexOrder');
            
            if (hexOrder && hexOrder.length > 0) {
                sortedHexes.sort((a, b) => {
                    let aSafe = UIManager.escapeHtml(a).replace(/[^a-zA-Z0-9]/g, '-');
                    let bSafe = UIManager.escapeHtml(b).replace(/[^a-zA-Z0-9]/g, '-');
                    let idxA = hexOrder.indexOf(aSafe);
                    let idxB = hexOrder.indexOf(bSafe);
                    if (idxA === -1 && idxB === -1) return a.localeCompare(b);
                    if (idxA === -1) return 1;
                    if (idxB === -1) return -1;
                    return idxA - idxB;
                });
            } else {
                sortedHexes.sort((a, b) => a.localeCompare(b));
            }
            
            if (hexGroups["Facility"]) {
                sortedHexes.unshift("Facility");
            }
            let html = '';
            let dragAttr = Settings.get('enable_reordering') ? `draggable="true"` : ``;
            for (let hex of sortedHexes) {
                let hexSafe = UIManager.escapeHtml(hex).replace(/[^a-zA-Z0-9]/g, '-');
                let count = hexGroups[hex].length;
                let isFacilityHex = hex === "Facility";
                let headerClass = isFacilityHex ? "goals-hex-header facility-header" : "goals-hex-header";
                
                html += `<div class="goals-hex-group draggable-hex" ${dragAttr} data-type="hex" data-hex="${hexSafe}">
                    <div class="${headerClass}" onclick="toggleGoalsHex('goals-hex-${hexSafe}')">
                        <h3 style="display:flex; align-items:center; gap:8px; margin:0;">${UIManager.escapeHtml(hex)} <span style="font-size:13px; color:#64748b; font-weight:normal;">(${count} pinned)</span></h3> 
                        <span id="goals-icon-${hexSafe}" style="font-size:12px;">▼</span>
                    </div>
                    <div id="goals-hex-${hexSafe}" class="goals-hex-content">`;
                
                let sortedCards = hexGroups[hex];
                let cardOrder = Settings.get('cardOrder');
                let prefOrder = cardOrder ? cardOrder[hexSafe] : null;
                if (prefOrder && prefOrder.length > 0) {
                    sortedCards.sort((a, b) => {
                        let idxA = prefOrder.indexOf(a.id.toString());
                        let idxB = prefOrder.indexOf(b.id.toString());
                        if (idxA === -1 && idxB === -1) return 0;
                        if (idxA === -1) return 1;
                        if (idxB === -1) return -1;
                        return idxA - idxB;
                    });
                } else {
                    sortedCards.sort((a, b) => {
                        let invA = State.globalInventories[a.id] || [];
                        let targetsA = invA.filter(i => parseInt(i.target) > 0).length;
                        let invB = State.globalInventories[b.id] || [];
                        let targetsB = invB.filter(i => parseInt(i.target) > 0).length;
                        return targetsB - targetsA;
                    });
                }
                    
                sortedCards.forEach(sp => {
                    html += renderCard(sp, hexSafe);
                });
                html += `</div></div>`;
            }
            container.innerHTML = html;
        } else {
            container.style.display = 'flex';
            let html = '';
            let sortedCards = [...targetStockpiles];
            let cardOrder = Settings.get('cardOrder');
            let prefOrder = cardOrder ? cardOrder['all'] : null;
            if (prefOrder && prefOrder.length > 0) {
                sortedCards.sort((a, b) => {
                    let idxA = prefOrder.indexOf(a.id.toString());
                    let idxB = prefOrder.indexOf(b.id.toString());
                    if (idxA === -1 && idxB === -1) return 0;
                    if (idxA === -1) return 1;
                    if (idxB === -1) return -1;
                    return idxA - idxB;
                });
            } else {
                sortedCards.sort((a, b) => {
                    let invA = State.globalInventories[a.id] || [];
                    let targetsA = invA.filter(i => parseInt(i.target) > 0).length;
                    let invB = State.globalInventories[b.id] || [];
                    let targetsB = invB.filter(i => parseInt(i.target) > 0).length;
                    return targetsB - targetsA;
                });
            }
            sortedCards.forEach(sp => {
                html += renderCard(sp, 'all');
            });
            container.innerHTML = html;
        }
        
        if (Settings.get('enable_reordering')) {
            document.body.classList.add('reorder-enabled');
            DragDropManager.initDragAndDrop();
        } else {
            document.body.classList.remove('reorder-enabled');
        }
    }

    static toggleGoalsHex(id) {
        let el = document.getElementById(id);
        let icon = document.getElementById(id.replace('goals-hex-', 'goals-icon-'));
        if (!el) return;
        let isHidden = el.style.display === 'none';
        el.style.display = isHidden ? 'flex' : 'none';
        if (icon) {
            icon.style.transform = isHidden ? 'rotate(0deg)' : 'rotate(-90deg)';
        }
    }

    static attachEventListeners() {
        ['searchHex', 'searchPOI', 'searchName', 'searchItem'].forEach(id => {
            const el = document.getElementById(id);
            if(el) el.addEventListener('input', () => this.applyFilters());
        });

        ['searchFacilityHex', 'searchFacilityPOI', 'searchFacilityName', 'searchFacilityItem'].forEach(id => {
            const el = document.getElementById(id);
            if(el) el.addEventListener('input', () => this.applyFilters());
        });
    }
}
