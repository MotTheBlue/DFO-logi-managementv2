import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';

export class StockpileManager {
    static async actionTogglePinned(event, id) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        UIManager.closeAllMenus();
        
        let canPin = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRole === 'user' || State.globalUserRestrictions?.managers_access;
        if (!canPin) { UIManager.showToast("Action restricted.", "error"); return; }
        
        let sp = State.globalStockpiles.find(s => s.id === id);
        if (sp) { 
            const { error } = await supabaseClient.from('stockpiles').update({ pinned: !sp.pinned }).eq('id', id);
            if (error) {
                UIManager.showToast(error.message, "error");
            } else {
                UIManager.showToast(!sp.pinned ? "Stockpile pinned." : "Stockpile unpinned.", "success");
                DatabaseManager.fetchDatabase();
            }
        }
    }

    static async actionTogglePinnedFromModal(event) {
        if (!State.currentModalId) return;
        await this.actionTogglePinned(event, State.currentModalId);
    }

    static async actionRename(event, id) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRestrictions?.managers_access;
        if (!hasManagerAccess) { UIManager.showToast("Action restricted.", "error"); return; }
        
        let sp = State.globalStockpiles.find(s => s.id === id);
        if (!sp) return;
        
        let currentDisplayName = sp.display_name || sp.name;
        let newName = await UIManager.customPrompt("Enter new display name for this entry:", currentDisplayName);
        if (!newName || newName.trim() === "" || newName === currentDisplayName) return;
        
        const { error } = await supabaseClient.from('stockpiles').update({ display_name: newName.trim() }).eq('id', id);
        if (error) UIManager.showToast(error.message, "error");
        else {
            UIManager.showToast("Display name updated successfully.", "success");
            DatabaseManager.fetchDatabase();
        }
    }

    static async actionRenameFromModal(event) {
        if (!State.currentModalId) return;
        await this.actionRename(event, State.currentModalId);
    }

    static async actionCopyScodeFromModal(event) {
        if (!State.currentModalId) return;
        let sp = State.globalStockpiles.find(s => s.id === State.currentModalId);
        if (!sp) return;
        
        if (sp.scode) {
            navigator.clipboard.writeText(sp.scode).then(() => {
                UIManager.showToast("Stockpile code copied to clipboard!", "success");
            }).catch(err => {
                UIManager.showToast("Failed to copy code: " + err, "error");
            });
        } else {
            UIManager.showToast("This stockpile does not have an access code.", "info");
        }
    }

    static async actionEditScodeFromModal(event) {
        if (!State.currentModalId) return;
        let sp = State.globalStockpiles.find(s => s.id === State.currentModalId);
        if (!sp) return;

        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRestrictions?.managers_access;
        if (!hasManagerAccess) { UIManager.showToast("Action restricted.", "error"); return; }

        let validCode = false;
        let newScode = null;
        let currentCode = sp.scode || "";
        while (!validCode) {
            newScode = await UIManager.customPrompt("Enter new 6-digit access code (or leave empty to remove):", currentCode);
            if (newScode === null) return; // cancelled
            if (newScode.trim() === "") {
                newScode = null;
                validCode = true;
            } else if (/^\d{6}$/.test(newScode.trim())) {
                newScode = newScode.trim();
                validCode = true;
            } else {
                await UIManager.customPrompt("Invalid code! It must be exactly 6 digits. Press Confirm to try again.", currentCode);
            }
        }

        const { error } = await supabaseClient.from('stockpiles').update({ scode: newScode }).eq('id', sp.id);
        if (error) {
            UIManager.showToast(error.message, "error");
        } else {
            UIManager.showToast("Stockpile code updated successfully.", "success");
            DatabaseManager.fetchDatabase();
        }
    }

    static async actionDeleteStockpileFromModal(event) {
        if (!State.currentModalId) return;
        let id = State.currentModalId;
        let sp = State.globalStockpiles.find(s => s.id === id);
        if (!sp) return;

        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRestrictions?.managers_access;

        if (!hasManagerAccess) {
            UIManager.showToast("You do not have permission to delete this stockpile.", "error");
            return;
        }

        if (await UIManager.customConfirm(`Are you sure you want to permanently delete '${sp.name}'?`)) {
            const { error } = await supabaseClient.from('stockpiles').delete().eq('id', id);
            if (error) {
                UIManager.showToast(error.message, "error");
            } else {
                UIManager.showToast("Stockpile deleted.", "success");
                document.getElementById('invModal').style.display = 'none';
                DatabaseManager.fetchDatabase();
            }
        }
    }

    static async actionToggleHiddenFromModal(event) {
        if (!State.currentModalId) return;
        let sp = State.globalStockpiles.find(s => s.id === State.currentModalId);
        if (!sp) return;
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRestrictions?.managers_access;
        if (!hasManagerAccess) { UIManager.showToast("Action restricted.", "error"); return; }
        
        let newHidden = !sp.hidden;
        const { error } = await supabaseClient.from('stockpiles').update({ hidden: newHidden }).eq('id', sp.id);
        if (error) {
            UIManager.showToast(error.message, "error");
        } else {
            sp.hidden = newHidden;
            UIManager.showToast(newHidden ? "Stockpile is now restricted to Managers." : "Stockpile is now public.", "success");
            
            // Re-render the modal header so the icon updates immediately
            InventoryManager.openInventory(State.currentModalId, State.currentModalName, State.currentModalType);
            
            // Fetch database in background to update table
            DatabaseManager.fetchDatabase();
        }
    }
}
