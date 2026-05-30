import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';

export class UploadManager {
    static pendingUploadData = null;
    static previewSort = { column: 'qty', direction: 'desc' };

    static parseCSVData(text, silent = false) {
        const lines = text.split("\n").map(l => l.trim()).filter(l => l !== "");
        const firstLine = lines[0].split(",");
        if (firstLine.length < 2) { if (!silent) UIManager.showToast("Invalid first line format.", "error"); return null; }
        
        const metaParts = firstLine[0].split(" - ");
        if (metaParts.length < 4) { if (!silent) UIManager.showToast("Invalid metadata format.", "error"); return null; }
        
        const hex = metaParts[0].trim();
        const poi = metaParts[1].trim();
        const type = metaParts[2].trim();
        
        if (type.includes("-")) {
            if (!silent) UIManager.showToast("Invalid data type: Type cannot contain hyphens (-).", "error");
            return null;
        }
        
        let nameParts = metaParts.slice(3);
        let coords = "";
        let lastPart = nameParts[nameParts.length - 1];
        
        if (lastPart && lastPart.includes("X:") && lastPart.includes("Y:")) {
            coords = nameParts.pop().trim();
        }
        const name = nameParts.join(" - ").trim();
        
        let parsedItems = [];
        let parsedItemNames = [];
        
        for (let i = 1; i < lines.length; i++) {
            let line = lines[i];
            if (line === "END OF ENTRY") continue;
            let lastCommaIdx = line.lastIndexOf(",");
            if (lastCommaIdx === -1) continue;
            
            let itemName = line.substring(0, lastCommaIdx).trim().replace(/’/g, "'");
            let qty = line.substring(lastCommaIdx + 1).trim();
            
            let baseName = itemName;
            let lower = baseName.toLowerCase();
            let isCrate = false;
            if (lower.endsWith("(crate)")) {
                baseName = baseName.substring(0, baseName.length - 7).trim();
                isCrate = true;
            } else if (lower.endsWith("crate")) {
                baseName = baseName.substring(0, baseName.length - 5).trim();
                isCrate = true;
            }
            
            let codename = State.globalNameToCodename?.[baseName.toLowerCase()] || baseName;
            let resolvedName = isCrate ? `${codename} (Crate)` : codename;

            parsedItems.push({ name: resolvedName, qty: qty, target: "0" });
            parsedItemNames.push(resolvedName);
        }
        
        const isPublic = name.toLowerCase().includes("public");
        
        return { hex, poi, type, name, coords, parsedItems, parsedItemNames, isPublic };
    }

    static handleCsvInput() {
        const text = document.getElementById('csvInput').value.trim();
        if (!text) {
            this.updateUploadButtons(null, true);
            return;
        }
        let data = this.parseCSVData(text, true);
        this.updateUploadButtons(data, true);
    }

    static updateUploadButtons(data, isLegacy) {
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
        
        const regBtnId = isLegacy ? 'regularUploadSubmit' : 'regularCommitBtn';
        const facBtnId = isLegacy ? 'facilityUploadSubmit' : 'facilityCommitBtn';
        
        const regBtn = document.getElementById(regBtnId);
        const facBtn = document.getElementById(facBtnId);
        
        // Reset defaults
        if (regBtn) {
            regBtn.style.display = 'block';
            regBtn.innerText = isLegacy ? 'Upload Data' : 'Upload as Regular';
        }
        if (facBtn) {
            facBtn.style.display = hasManagerAccess ? 'block' : 'none';
            facBtn.innerText = isLegacy ? 'Upload as Facility Stockpile' : 'Upload as Facility';
        }

        if (!data) return;

        let existsAsRegular = State.globalStockpiles.find(s => s.hex === data.hex && s.poi === data.poi && s.type === data.type && s.name === data.name && !s.is_facility);
        let existsAsFacility = State.globalStockpiles.find(s => s.hex === data.hex && s.poi === data.poi && s.type === data.type && s.name === data.name && s.is_facility);

        if (existsAsRegular && !existsAsFacility) {
            if (regBtn) regBtn.innerText = 'Update Stockpile';
            if (facBtn) facBtn.style.display = 'none';
        } else if (existsAsFacility && !existsAsRegular) {
            if (regBtn) regBtn.style.display = 'none';
            if (facBtn) {
                facBtn.style.display = 'block'; 
                facBtn.innerText = 'Update Facility';
            }
        } else if (existsAsRegular && existsAsFacility) {
            if (regBtn) regBtn.innerText = 'Update Stockpile';
            if (facBtn) {
                facBtn.style.display = 'block';
                facBtn.innerText = 'Update Facility';
            }
        }
    }

    static parseAndPreviewCSV() {
        const text = document.getElementById('csvInput').value.trim();
        if (!text) { UIManager.showToast("Input is empty.", "error"); return; }
        
        let data = this.parseCSVData(text);
        if (!data) return;
        
        this.pendingUploadData = data;
        
        const mdContainer = document.getElementById('uploadPreviewMetadata');
        if (mdContainer) {
            mdContainer.innerHTML = `
                <div><strong>Category:</strong> ${UIManager.escapeHtml(data.hex)}</div>
                <div><strong>POI:</strong> ${UIManager.escapeHtml(data.poi)}</div>
                <div><strong>Type:</strong> <span style="color:var(--warning);">${UIManager.escapeHtml(data.type)}</span></div>
                <div><strong>Name:</strong> ${UIManager.escapeHtml(data.name)}</div>
                ${data.coords ? `<div><strong>Coords:</strong> ${UIManager.escapeHtml(data.coords)}</div>` : ''}
            `;
        }
        
        document.getElementById('uploadInputSection').style.display = 'none';
        document.getElementById('uploadPreviewSection').style.display = 'flex';
        
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
        const facilityBtn = document.getElementById('facilityCommitBtn');
        if (facilityBtn) {
            facilityBtn.style.display = hasManagerAccess ? 'block' : 'none';
        }
        
        document.getElementById('uploadPreviewSearch').value = '';
        this.renderUploadPreview();
    }

    static filterUploadPreview() {
        this.renderUploadPreview();
    }

    static sortUploadPreview(column) {
        if (this.previewSort.column === column) {
            this.previewSort.direction = this.previewSort.direction === 'asc' ? 'desc' : 'asc';
        } else {
            this.previewSort.column = column;
            this.previewSort.direction = 'asc';
        }
        this.renderUploadPreview();
    }

    static renderUploadPreview() {
        if (!this.pendingUploadData) return;
        
        let search = document.getElementById('uploadPreviewSearch').value.toLowerCase();
        let items = this.pendingUploadData.parsedItems.filter(i => {
            let displayName = UIManager.getDisplayName(i.name);
            return displayName.toLowerCase().includes(search);
        });
        
        items.sort((a, b) => {
            let valA, valB;
            if (this.previewSort.column === 'qty') {
                valA = parseInt(a.qty) || 0;
                valB = parseInt(b.qty) || 0;
            } else {
                valA = UIManager.getDisplayName(a.name).toLowerCase();
                valB = UIManager.getDisplayName(b.name).toLowerCase();
            }
            if (valA < valB) return this.previewSort.direction === 'asc' ? -1 : 1;
            if (valA > valB) return this.previewSort.direction === 'asc' ? 1 : -1;
            return 0;
        });
        
        let nameIcon = document.getElementById('sort-preview-name');
        let qtyIcon = document.getElementById('sort-preview-qty');
        if(nameIcon) nameIcon.innerText = this.previewSort.column === 'name' ? (this.previewSort.direction === 'asc' ? '▲' : '▼') : '';
        if(qtyIcon) qtyIcon.innerText = this.previewSort.column === 'qty' ? (this.previewSort.direction === 'asc' ? '▲' : '▼') : '';
        
        let tbody = document.getElementById('uploadPreviewTableBody');
        if (!tbody) return;
        
        if (items.length === 0) {
            tbody.innerHTML = `<tr><td colspan="2" style="text-align:center; padding:15px; color:#64748b;">No items match the filter.</td></tr>`;
            return;
        }
        
        let html = '';
        items.forEach(i => {
            let iconHtml = UIManager.getItemIconHtml(i.name, 16);

            html += `<tr style="border-bottom: 1px solid var(--panel-border);">
                <td style="padding: 10px; font-weight: 500; color: white; width: 70%; display: flex; align-items: center;">${iconHtml}${UIManager.escapeHtml(UIManager.getDisplayName(i.name))}</td>
                <td style="padding: 10px; text-align: right; width: 30%; color: var(--accent);">${parseInt(i.qty).toLocaleString()}</td>
            </tr>`;
        });
        tbody.innerHTML = html;
    }

    static resetUploadModal() {
        this.pendingUploadData = null;
        document.getElementById('uploadInputSection').style.display = 'block';
        document.getElementById('uploadPreviewSection').style.display = 'none';
    }

    static async processUpload(isFacilityBtn = false) {
        const text = document.getElementById('csvInput').value.trim();
        if (!text) { UIManager.showToast("Input is empty.", "error"); return; }
        
        let data = this.parseCSVData(text);
        if (!data) return;
        
        this.pendingUploadData = data;
        await this.commitUpload(isFacilityBtn);
    }

    static async commitUpload(isFacilityBtn = false) {
        if (!this.pendingUploadData) { UIManager.showToast("No data to upload.", "error"); return; }
        
        let { hex, poi, type, name, coords, parsedItems, parsedItemNames, isPublic } = this.pendingUploadData;
        const isFacility = isFacilityBtn;

        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';

        if (!State.globalTemplates[type]) {
            if (hasManagerAccess) {
                const { error: tErr } = await supabaseClient.from('templates').insert({ type: type, items: parsedItemNames });
                if (tErr) { UIManager.showToast("Error creating template: " + tErr.message, "error"); return; }
                State.globalTemplates[type] = parsedItemNames;
                UIManager.showToast(`Created new validation template for type: ${type}`, "success");
            } else {
                UIManager.showToast(`Warning: '${type}' is a new custom type and will require manager review.`, "info");
            }
        } else {
            let templateItems = State.globalTemplates[type] || [];
            let templateBases = templateItems.map(item => {
                let baseName = item;
                let lower = baseName.toLowerCase();
                if (lower.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
                else if (lower.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
                return baseName.toLowerCase();
            });

            for (let item of parsedItemNames) {
                let baseName = item;
                let lower = baseName.toLowerCase();
                if (lower.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
                else if (lower.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();

                if (!templateBases.includes(baseName.toLowerCase())) {
                    if (hasManagerAccess) {
                        UIManager.showToast(`Validation Failed: '${item}' is not a valid item for a '${type}' stockpile.`, "error");
                        return;
                    }
                }
            }
        }
        
        let existingSp = State.globalStockpiles.find(s => s.hex === hex && s.poi === poi && s.type === type && s.name === name && !!s.is_facility === isFacility);
        
        let scode = null;
        if (!isPublic) {
            if (existingSp) {
                scode = existingSp.scode;
            } else {
                let validCode = false;
                while (!validCode) {
                    scode = await UIManager.customPrompt("This is a private/regiment stockpile. Please enter a 6-digit access code:", "");
                    if (scode === null) {
                        UIManager.showToast("Upload cancelled.", "info");
                        return;
                    }
                    if (/^\d{6}$/.test(scode)) {
                        validCode = true;
                    } else {
                        await UIManager.customPrompt("Invalid code! It must be exactly 6 digits. Press Confirm to try again.", "");
                    }
                }
            }
        }
        
        if (existingSp) {
            let existingInv = State.globalInventories[existingSp.id] || [];
            let newInv = parsedItems.map(pItem => {
                let eItem = existingInv.find(e => e.name === pItem.name);
                let t = eItem && eItem.target !== undefined ? parseInt(eItem.target) || 0 : 0;
                let tc = eItem && eItem.target_crates !== undefined ? parseInt(eItem.target_crates) || 0 : 0;
                return { name: pItem.name, qty: pItem.qty, target: t, target_crates: tc };
            });
            
            existingInv.forEach(eItem => {
                let t = eItem.target !== undefined ? parseInt(eItem.target) || 0 : 0;
                let tc = eItem.target_crates !== undefined ? parseInt(eItem.target_crates) || 0 : 0;
                if ((t > 0 || tc > 0) && !newInv.find(n => n.name === eItem.name)) {
                    newInv.push({ name: eItem.name, qty: 0, target: t, target_crates: tc });
                }
            });
            
            const { error } = await supabaseClient.from('stockpiles').update({
                inventory: newInv,
                coords: coords || existingSp.coords,
                last_modified: new Date().toISOString(),
                updated_by: State.globalUser?.discord_id || null
            }).eq('id', existingSp.id);

            if (error) {
                UIManager.showToast("Failed to update: " + error.message, "error");
            } else {
                UIManager.showToast(`Stockpile updated successfully!`, "success");
                document.getElementById('uploadModal').style.display = 'none';
                document.getElementById('csvInput').value = '';
                this.pendingUploadData = null;
                DatabaseManager.fetchDatabase();
            }
        } else {
            const newSp = {
                hex: hex, poi: poi, type: type, name: name, coords: coords,
                is_facility: isFacility, scode: scode, inventory: parsedItems,
                uploader: State.globalUser?.discord_id || null,
                updated_by: State.globalUser?.discord_id || null
            };
            
            if (hasManagerAccess) {
                newSp.pinned = isFacility ? true : false;
                const { error } = await supabaseClient.from('stockpiles').insert(newSp);
                
                if (error) UIManager.showToast("Failed to upload: " + error.message, "error");
                else {
                    UIManager.showToast(`Created new ${isFacility ? 'facility' : 'stockpile'}: ${name}`, "success");
                    document.getElementById('uploadModal').style.display = 'none';
                    document.getElementById('csvInput').value = '';
                    this.pendingUploadData = null;
                    DatabaseManager.fetchDatabase(); 
                }
            } else {
                let pendingSp = { ...newSp };
                delete pendingSp.updated_by;

                if (State.globalUser && State.globalUser.discord_id) {
                    const { data: existingPending, error: countErr } = await supabaseClient
                        .from('pending_stockpiles')
                        .select('*')
                        .eq('uploader', State.globalUser.discord_id);
                        
                    if (existingPending) {
                        let match = existingPending.find(s => s.name === name && s.hex === hex && s.poi === poi);
                        if (match) {
                            pendingSp.uploader = State.globalUser.discord_id;
                            const { error: updErr } = await supabaseClient.from('pending_stockpiles').update(pendingSp).eq('id', match.id);
                            if (updErr) UIManager.showToast("Failed to update pending stockpile: " + updErr.message, "error");
                            else {
                                UIManager.showToast(`Updated pending stockpile ${name}!`, "success");
                                document.getElementById('uploadModal').style.display = 'none';
                                document.getElementById('csvInput').value = '';
                                this.pendingUploadData = null;
                            }
                            return;
                        }

                        if (existingPending.length >= 2) {
                            UIManager.showToast("You have reached the maximum limit of 2 pending stockpile uploads. Wait for manager approval.", "error");
                            return;
                        }
                    }
                }

                pendingSp.uploader = State.globalUser?.discord_id || null;
                const { error } = await supabaseClient.from('pending_stockpiles').insert(pendingSp);
                
                if (error) UIManager.showToast("Failed to submit to pending queue: " + error.message, "error");
                else {
                    UIManager.showToast("Your upload has been submitted for manager approval.", "success");
                    document.getElementById('uploadModal').style.display = 'none';
                    document.getElementById('csvInput').value = '';
                    this.pendingUploadData = null;
                }
            }
        }
    }
}
