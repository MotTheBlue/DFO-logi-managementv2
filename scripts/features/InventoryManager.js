import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';
import { Settings } from '../core/Settings.js';

export class InventoryManager {
    static markedMissingItems = new Set();
    static hasShownTargetToast = false;

    static openInventory(id, name, type) {
        const mod = document.getElementById('invModal');
        if (!mod) return;
        mod.style.display = "flex"; 
        State.setModalInfo(id, name, type);

        const headerActions = document.getElementById('modalHeaderActions');
        let pinBtn = State.globalUserRole === 'elevated' 
            ? `<button class="btn-icon" onclick="actionTogglePinnedFromModal(event)" title="Toggle Pin">📌</button>` 
            : '';
        
        let titleHtml = State.globalUserRole === 'elevated' 
            ? `<span class="editable-title" onclick="actionRenameFromModal(event)" title="Click to rename">${UIManager.escapeHtml(name)}</span>`
            : `<span>${UIManager.escapeHtml(name)}</span>`;
            
        headerActions.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px;">
                ${pinBtn}
                <button class="btn-icon" onclick="actionCopyScodeFromModal(event)" title="Copy Scode">📋</button>
            </div>
            <h3 style="margin:0; font-weight:600;">${titleHtml} Contents</h3>
        `;

        const massTargetBtnContainer = document.getElementById('massTargetBtnContainer');
        if (massTargetBtnContainer) {
            massTargetBtnContainer.style.display = (State.globalUserRole === 'elevated') ? 'flex' : 'none';
        }
        
        const inv = State.globalInventories[id] || [];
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
        
        inv.forEach(item => {
            if (searchTerm !== "" && !item.name.toLowerCase().includes(searchTerm)) return;

            let q = parseInt(item.qty) || 0;
            let t = parseInt(item.target) || 0;
            
            if (q === 0 && t === 0 && !item._isNewMarked) return;
            
            let warningHtml = '';
            if (q === 0 && t === 0 && item._isNewMarked) {
                warningHtml = `<span title="Not making changes to target will discard record" style="margin-left: 8px; font-size:14px; cursor:help;">⚠️</span>`;
            }
            
            visibleCount++;
            let qtyDisplay = `<span class="inv-qty">${item.qty}</span>`;
            if (t > 0) {
                qtyDisplay = `<div class="inv-qty target-text">
                    <span class="qty-current">${item.qty}</span> / 
                    <span class="qty-target">${item.target}</span>
                </div>`;
            }
            
            let safeName = UIManager.escapeHtml(item.name);
            let targetBtnHtml = '';
            if (State.globalUserRole === 'elevated') {
                targetBtnHtml = `<button class="btn-icon" onclick="inlineEditTarget(this, '${id}', '${safeName}', '${item.target}')" style="margin-left:12px; padding:4px 8px; font-size:11px;">Target</button>`;
            }
            
            html += `<div class="inv-item">
                <span style="display:flex; align-items:center;">${item.name} ${warningHtml}</span> 
                <div class="qty-box">
                    ${qtyDisplay}
                    ${targetBtnHtml}
                </div>
            </div>`;
        });

        if (visibleCount === 0) {
            html = "<em style='color:#64748b;'>No items with quantity > 0 or active targets.</em>";
        }
        
        document.getElementById('modalBody').innerHTML = html;
    }

    static inlineEditTarget(btn, id, itemName, currentTarget) {
        if (State.globalUserRole !== 'elevated') { UIManager.showToast("Action restricted.", "error"); return; }
        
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
        input.style.background = 'rgba(15,23,42,0.8)';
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
            if (invItem) { invItem.target = targetValue; } 
            else { State.globalInventories[id].push({ name: itemName, qty: "0", target: targetValue }); }
            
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
        if (State.globalUserRole !== 'elevated') { UIManager.showToast("Action restricted.", "error"); return; }
        if (!State.currentModalId || !State.currentModalType) return;
        
        this.markedMissingItems.clear();
        let templateItems = State.globalTemplates[State.currentModalType] || [];
        let validItemsSet = new Set([...templateItems, ...Array.from(State.globalValidItems[State.currentModalType] || [])]);
        let allValidItems = Array.from(validItemsSet);
        let currentInv = State.globalInventories[State.currentModalId] || [];
        
        let missingItems = allValidItems.filter(vItem => {
            let existing = currentInv.find(i => i.name === vItem);
            return !existing || (parseInt(existing.qty) === 0 && parseInt(existing.target) === 0 && !existing._isNewMarked);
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
                html += `<div class="target-row target-manager-item" data-name="${UIManager.escapeHtml(item)}">
                    <span>${item}</span>
                    <button class="btn-icon" onclick="toggleMarkMissingItem(this, '${UIManager.escapeHtml(item)}')" style="font-size:18px; color:var(--accent);">➕</button>
                </div>`;
            });
        }
        document.getElementById('targetList').innerHTML = html;
    }

    static toggleMarkMissingItem(btn, itemName) {
        if (this.markedMissingItems.has(itemName)) {
            this.markedMissingItems.delete(itemName);
            btn.innerHTML = '➕';
            btn.style.color = 'var(--accent)';
        } else {
            this.markedMissingItems.add(itemName);
            btn.innerHTML = '✅';
            btn.style.color = 'var(--success)';
        }
    }

    static filterTargetList() {
        const search = document.getElementById('targetSearch').value.toLowerCase();
        const rows = document.querySelectorAll('.target-manager-item');
        rows.forEach(row => {
            let name = row.getAttribute('data-name').toLowerCase();
            if(name.includes(search)) row.style.display = 'flex';
            else row.style.display = 'none';
        });
    }

    static applyMarkedTargets() {
        if (!State.globalInventories[State.currentModalId]) State.globalInventories[State.currentModalId] = [];
        
        this.markedMissingItems.forEach(itemName => {
            let existingItem = State.globalInventories[State.currentModalId].find(i => i.name === itemName);
            if (!existingItem) {
                State.globalInventories[State.currentModalId].push({ name: itemName, qty: "0", target: "0", _isNewMarked: true });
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
        
        if (State.globalInventories[State.currentModalId]) {
            State.globalInventories[State.currentModalId] = State.globalInventories[State.currentModalId].filter(i => {
                let q = parseInt(i.qty) || 0;
                let t = parseInt(i.target) || 0;
                return q > 0 || t > 0;
            });
        }

        const { error } = await supabaseClient.from('stockpiles').update({ inventory: State.globalInventories[State.currentModalId] }).eq('id', State.currentModalId);
        if (error) {
            UIManager.showToast(error.message, "error");
        } else {
            UIManager.showToast("Targets successfully saved!", "success");
            DatabaseManager.fetchDatabase();
        }
    }
}
