import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';
import { InventoryManager } from './InventoryManager.js';

export class ApprovalManager {
    static pendingStockpiles = [];

    static async openApprovals() {
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRestrictions?.managers_access;
        if (!hasManagerAccess) {
            UIManager.showToast("Access Denied: Managers only.", "error");
            return;
        }

        const modal = document.getElementById('approvalsModal');
        if (modal) modal.style.display = 'flex';

        await this.fetchPending();
    }

    static async fetchPending() {
        const body = document.getElementById('approvalsTableBody');
        if (!body) return;
        body.innerHTML = `<tr><td colspan="6" style="text-align:center;">Loading...</td></tr>`;

        const { data, error } = await supabaseClient.from('pending_stockpiles').select('*').order('created_at', { ascending: false });
        
        if (error) {
            UIManager.showToast("Failed to fetch pending stockpiles: " + error.message, "error");
            body.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--error);">Error loading data.</td></tr>`;
            return;
        }

        this.pendingStockpiles = data || [];
        this.renderPendingTable();
    }

    static renderPendingTable() {
        const body = document.getElementById('approvalsTableBody');
        if (!body) return;

        if (this.pendingStockpiles.length === 0) {
            body.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--text-secondary);">No pending stockpiles requiring approval.</td></tr>`;
            return;
        }

        let html = '';
        this.pendingStockpiles.forEach(sp => {
            let dateStr = new Date(sp.created_at).toLocaleString();
            let isNewType = !State.globalTemplates[sp.type];
            let typeHtml = isNewType 
                ? `<span style="color: var(--warning); font-weight: bold;" title="New custom type! Will be added to templates upon approval.">⚠️ ${UIManager.escapeHtml(sp.type)}</span>`
                : UIManager.escapeHtml(sp.type);

            html += `
                <tr class="table-row-hover">
                    <td>${UIManager.escapeHtml(sp.uploaded_by)}</td>
                    <td>${UIManager.escapeHtml(sp.name)}</td>
                    <td>${UIManager.escapeHtml(sp.hex)} / ${UIManager.escapeHtml(sp.poi)}</td>
                    <td>${typeHtml}</td>
                    <td>${dateStr}</td>
                    <td>
                        <div style="display:flex; gap:8px;">
                            <button class="btn btn-secondary" style="padding: 4px 8px; font-size: 12px;" onclick="ApprovalManager.viewContents('${sp.id}')">View</button>
                            <button class="btn btn-primary" style="padding: 4px 8px; font-size: 12px; background: var(--success); border-color: var(--success);" onclick="ApprovalManager.approveStockpile('${sp.id}')">Approve</button>
                            <button class="btn btn-danger" style="padding: 4px 8px; font-size: 12px;" onclick="ApprovalManager.rejectStockpile('${sp.id}')">Reject</button>
                        </div>
                    </td>
                </tr>
            `;
        });
        body.innerHTML = html;
    }

    static viewContents(id) {
        let sp = this.pendingStockpiles.find(s => s.id === id);
        if (!sp) return;

        let invHtml = '<ul style="margin: 0; padding-left: 20px;">';
        (sp.inventory || []).forEach(item => {
            invHtml += `<li><strong>${UIManager.escapeHtml(item.name)}</strong>: ${item.qty}</li>`;
        });
        invHtml += '</ul>';

        let isNewType = !State.globalTemplates[sp.type];
        let extraInfo = isNewType ? `<p style="color: var(--warning);"><strong>Note:</strong> '${sp.type}' is a new custom type.</p>` : '';

        UIManager.showModal(`Contents of ${sp.name}`, `
            <div style="color: var(--text-primary); max-height: 400px; overflow-y: auto;">
                <p><strong>Uploader:</strong> ${UIManager.escapeHtml(sp.uploaded_by)}</p>
                <p><strong>Hex:</strong> ${UIManager.escapeHtml(sp.hex)}</p>
                <p><strong>POI:</strong> ${UIManager.escapeHtml(sp.poi)}</p>
                <p><strong>Type:</strong> ${UIManager.escapeHtml(sp.type)}</p>
                <p><strong>SCode:</strong> ${sp.scode ? UIManager.escapeHtml(sp.scode) : 'Public'}</p>
                ${extraInfo}
                <hr style="border: none; border-top: 1px solid var(--panel-border); margin: 10px 0;">
                <h4>Inventory Items</h4>
                ${invHtml}
            </div>
        `);
    }

    static async approveStockpile(id) {
        let sp = this.pendingStockpiles.find(s => s.id === id);
        if (!sp) return;

        // If it's a new type, add it to templates
        if (!State.globalTemplates[sp.type]) {
            let itemNames = (sp.inventory || []).map(i => i.name);
            const { error: tErr } = await supabaseClient.from('templates').insert({ type: sp.type, items: itemNames });
            if (tErr) { 
                UIManager.showToast("Failed to register new template: " + tErr.message, "error"); 
                return;
            }
            State.globalTemplates[sp.type] = itemNames;
            UIManager.showToast(`Registered new template: ${sp.type}`, "success");
        }

        // Move to stockpiles table
        const newSp = {
            hex: sp.hex, 
            poi: sp.poi, 
            type: sp.type, 
            name: sp.name, 
            coords: sp.coords,
            is_facility: sp.is_facility, 
            scode: sp.scode, 
            inventory: sp.inventory,
            uploaded_by: sp.uploaded_by,
            pinned: sp.is_facility ? true : false
        };

        const { data: existingMatches } = await supabaseClient.from('stockpiles')
            .select('id')
            .eq('name', sp.name)
            .eq('hex', sp.hex)
            .eq('poi', sp.poi)
            .eq('type', sp.type);

        if (existingMatches && existingMatches.length > 0) {
            const { error: updErr } = await supabaseClient.from('stockpiles').update({
                inventory: newSp.inventory,
                uploaded_by: newSp.uploaded_by,
                last_modified: new Date().toISOString()
            }).eq('id', existingMatches[0].id);

            if (updErr) {
                UIManager.showToast("Failed to merge approval: " + updErr.message, "error");
                return;
            }
        } else {
            const { error: insErr } = await supabaseClient.from('stockpiles').insert(newSp);
            if (insErr) {
                UIManager.showToast("Failed to approve stockpile: " + insErr.message, "error");
                return;
            }
        }

        // Delete from pending
        await supabaseClient.from('pending_stockpiles').delete().eq('id', id);
        
        UIManager.showToast(`Approved ${sp.name}!`, "success");
        this.fetchPending();
        DatabaseManager.fetchDatabase(); // Refresh main dashboard
    }

    static async rejectStockpile(id) {
        let sp = this.pendingStockpiles.find(s => s.id === id);
        if (!sp) return;

        if (await UIManager.customConfirm(`Are you sure you want to reject and delete pending stockpile '${sp.name}'?`)) {
            const { error } = await supabaseClient.from('pending_stockpiles').delete().eq('id', id);
            if (error) {
                UIManager.showToast("Failed to reject: " + error.message, "error");
            } else {
                UIManager.showToast(`Rejected ${sp.name}.`, "success");
                this.fetchPending();
            }
        }
    }
}
