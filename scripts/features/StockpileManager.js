import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';

export class StockpileManager {
    static async actionTogglePinned(event, id) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        UIManager.closeAllMenus();
        if (State.globalUserRole !== 'elevated') { UIManager.showToast("Action restricted.", "error"); return; }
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
        if (State.globalUserRole !== 'elevated') { UIManager.showToast("Action restricted.", "error"); return; }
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
}
