import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { supabaseClient } from '../api/SupabaseClient.js';

export class GlobalInventoryManager {
    static globalItems = [];
    static currentSort = { column: 'qty', direction: 'desc' };

    static computeGlobalInventory() {
        let itemMap = {};

        // Iterate over all stockpiles
        State.globalStockpiles.forEach(sp => {
            const inv = State.globalInventories[sp.id];
            if (!Array.isArray(inv)) return;
            
            inv.forEach(item => {
                let qty = parseInt(item.qty) || 0;
                if (qty <= 0) return;
                
                let itemName = item.name ? String(item.name).trim() : "Unknown Item";
                if (!itemName) itemName = "Unknown Item";
                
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
                itemMap[itemName].locations.push({
                    spName: locName,
                    hex: sp.hex,
                    qty: qty
                });
            });
        });

        // Convert map to array
        this.globalItems = Object.values(itemMap);
        this.renderAll();
    }

    static applyFilters() {
        let searchTerm = "";
        let searchInput = document.getElementById('searchGlobalItem');
        if (searchInput) {
            searchTerm = searchInput.value.toLowerCase();
        }

        let filtered = this.globalItems.filter(item => {
            if (searchTerm !== "") {
                let lowerName = item.name ? String(item.name).toLowerCase() : "";
                if (!lowerName.includes(searchTerm)) return false;
            }
            return true;
        });

        return filtered;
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

        let pinnedItems = State.globalTemplates['pinned_items'] || [];
        let html = '';

        data.forEach(item => {
            let isPinned = pinnedItems.includes(item.name);
            let rowStyle = isPinned ? 'background-color: rgba(16, 185, 129, 0.1); cursor: pointer;' : 'cursor: pointer;';
            
            html += `<tr class="data-row" style="${rowStyle}" onclick="GlobalInventoryManager.actionTogglePin(event, '${UIManager.escapeHtml(item.name).replace(/'/g, "\\'")}')" title="Click to ${isPinned ? 'unpin' : 'pin'}">
                <td>
                    <div style="display:flex; align-items:center;">
                        ${UIManager.escapeHtml(item.name)}
                    </div>
                </td>
                <td style="font-weight: 600; color: var(--accent);">${item.totalQty.toLocaleString()}</td>
            </tr>`;
        });

        tbody.innerHTML = html;
    }

    static renderPinnedItems() {
        const container = document.getElementById('pinnedItemsContainer');
        const section = document.getElementById('pinnedItemsSection');
        if (!container || !section) return;

        let pinnedItems = State.globalTemplates['pinned_items'] || [];
        
        if (pinnedItems.length === 0) {
            section.style.display = 'none';
            return;
        }

        // Only show pinned items that actually exist in the global items
        let activePinnedItems = pinnedItems.map(pName => this.globalItems.find(i => i.name === pName)).filter(i => i);
        
        if (activePinnedItems.length === 0) {
            section.style.display = 'none';
            return;
        }

        section.style.display = 'block';
        let html = '';
        
        let isManager = State.globalUserRole === 'elevated' || State.globalUserRole === 'admin';
        let dragAttr = isManager ? 'draggable="true"' : '';
        let dragClass = isManager ? 'draggable-global-card' : '';

        activePinnedItems.forEach(item => {
            html += `<div class="goal-card ${dragClass}" ${dragAttr} data-type="global-card" data-id="${UIManager.escapeHtml(item.name)}">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; padding-bottom: 4px;">
                    <h3 style="margin: 0; color: white; border-bottom: none; padding-bottom: 0;">${UIManager.escapeHtml(item.name)}</h3>
                    <span style="font-weight: 700; color: var(--accent); font-size: 16px;">${item.totalQty.toLocaleString()}</span>
                </div>
                <div style="font-size: 11px; color: #94a3b8; font-weight: 600; margin-bottom: 6px; letter-spacing: 0.5px;">---------- IN STOCKPILES ----------</div>
                <div style="max-height: 150px; overflow-y: auto; padding-right: 5px;">`;
            
            // Sort locations by quantity descending
            let sortedLocations = [...item.locations].sort((a, b) => b.qty - a.qty);
            
            sortedLocations.forEach(loc => {
                html += `<div class="goal-item" style="padding: 4px 0; border: none; background: transparent;">
                    <span style="font-size: 13px;">${UIManager.escapeHtml(loc.spName)} <span style="color:#64748b; font-size:11px;">(${UIManager.escapeHtml(loc.hex)})</span></span>
                    <span style="font-weight: 600; color: white;">${loc.qty.toLocaleString()}</span>
                </div>`;
            });

            html += `</div></div>`;
        });

        container.innerHTML = html;
        if (isManager && window.DragDropManager) {
            window.DragDropManager.initDragAndDrop();
        }
    }

    static async actionTogglePin(event, itemName) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        
        if (State.globalUserRole !== 'elevated' && State.globalUserRole !== 'admin') { 
            // In foxho, the user explicitly asked to restrict actions to elevated users. Wait, if everyone can see it, can everyone pin it? 
            // If they are saved globally, they should be restricted to elevated users so regular users don't mess up the layout.
            UIManager.showToast("Only managers can pin global items.", "error"); 
            return; 
        }

        let pinnedItems = State.globalTemplates['pinned_items'] || [];
        let isPinned = pinnedItems.includes(itemName);

        if (isPinned) {
            pinnedItems = pinnedItems.filter(i => i !== itemName);
        } else {
            pinnedItems.push(itemName);
        }

        // Optimistic update
        let hasExisting = State.globalTemplates['pinned_items'] !== undefined;
        State.globalTemplates['pinned_items'] = pinnedItems;
        this.renderAll();

        let req;
        if (hasExisting) {
            req = supabaseClient.from('templates').update({ items: pinnedItems }).eq('type', 'pinned_items');
        } else {
            req = supabaseClient.from('templates').insert({ type: 'pinned_items', items: pinnedItems });
        }

        const { error } = await req;

        if (error) {
            UIManager.showToast("Failed to save pin state: " + error.message, "error");
            // Revert on error could be done here
        } else {
            UIManager.showToast(isPinned ? "Item unpinned" : "Item pinned", "success");
            if (window.DragDropManager) window.DragDropManager.initDragAndDrop();
        }
    }

    static async savePinnedOrder() {
        if (State.globalUserRole !== 'elevated' && State.globalUserRole !== 'admin') {
            UIManager.showToast("Only managers can reorder global items.", "error");
            this.renderAll(); // Re-render to revert order
            return;
        }

        const container = document.getElementById('pinnedItemsContainer');
        if (!container) return;
        
        const cards = container.querySelectorAll('.draggable-global-card');
        let newOrder = Array.from(cards).map(card => {
            // Unescape the ID we put in the DOM to get the real item name back
            let el = document.createElement('textarea');
            el.innerHTML = card.dataset.id;
            return el.value;
        });

        let hasExisting = State.globalTemplates['pinned_items'] !== undefined;
        State.globalTemplates['pinned_items'] = newOrder;

        let req;
        if (hasExisting) {
            req = supabaseClient.from('templates').update({ items: newOrder }).eq('type', 'pinned_items');
        } else {
            req = supabaseClient.from('templates').insert({ type: 'pinned_items', items: newOrder });
        }

        const { error } = await req;
        if (error) {
            UIManager.showToast("Failed to save global order: " + error.message, "error");
        } else {
            UIManager.showToast("Global order saved.", "success");
        }
    }

    static renderAll() {
        this.renderGlobalTable();
        this.renderPinnedItems();
    }
}
