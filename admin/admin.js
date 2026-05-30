const SUPABASE_URL = 'https://ycvoizbvjmibqklyfhfx.supabase.co/';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inljdm9pemJ2am1pYnFrbHlmaGZ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkzMDQ2OTMsImV4cCI6MjA5NDg4MDY5M30.2sT0BrwOjR5LUzlF4uEkhjdrcTUOG6t4zrWNfMABIls';
const customToken = localStorage.getItem('custom_discord_token');
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
        headers: customToken ? { Authorization: `Bearer ${customToken}` } : {}
    }
});
const DISCORD_CLIENT_ID = '1506417402211205151';

let stockpilesData = [];
let templatesData = [];
let itemsConfigData = [];
let globalUsersMap = {};
let globalUser = null;
let whitelistData = [];

window.onload = async function() { 
    try {
        const hash = window.location.hash;
        if (hash && hash.includes('access_token=')) {
            const params = new URLSearchParams(hash.substring(1));
            const accessToken = params.get('access_token');
            if (accessToken) {
                window.history.replaceState(null, null, window.location.pathname);
                await exchangeTokenWithEdgeFunction(accessToken);
                return;
            }
        }
        
        handleSessionState(!!customToken);
    } catch (err) {
        console.error("Initialization error:", err);
    }
};

async function exchangeTokenWithEdgeFunction(discordToken) {
    showToast("Authenticating with Discord...", "info");
    try {
        const response = await fetch('https://ycvoizbvjmibqklyfhfx.supabase.co/functions/v1/discord-auth', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
            },
            body: JSON.stringify({ discord_token: discordToken })
        });
        if (!response.ok) throw new Error("Failed to verify Discord token.");
        const data = await response.json();
        if (data.supabase_token) {
            localStorage.setItem('custom_discord_token', data.supabase_token);
            localStorage.setItem('discord_user', JSON.stringify(data.user));
            showToast("Authentication successful! Reloading...", "success");
            setTimeout(() => window.location.reload(), 1000);
        } else {
            throw new Error(data.error || "Unknown authentication error");
        }
    } catch (error) {
        showToast("Authentication failed: " + error.message, "error");
    }
}

async function handleSessionState(isLoggedIn) {
    try {
        const loginBtn = document.getElementById('loginBtn');
        const logoutBtn = document.getElementById('logoutBtn');
        const adminContent = document.getElementById('adminContent');
        const unauthorizedMsg = document.getElementById('unauthorizedMessage');

        if (isLoggedIn) {
            const discordUser = JSON.parse(localStorage.getItem('discord_user') || '{}');
            globalUser = discordUser;
            let discordId = globalUser.discord_id;
            
            loginBtn.style.display = 'none';
            logoutBtn.style.display = 'block';
            
            const discordName = discordUser.name || 'Admin';
            logoutBtn.innerText = `Logout (${discordName})`;

            const { data: userData } = await supabaseClient
                .from('users')
                .select('access_level')
                .eq('discord_id', discordId)
                .maybeSingle();

            if (userData && userData.access_level === 'admin') {
                unauthorizedMsg.style.display = 'none';
                adminContent.style.display = 'block';
                fetchUsers();
                fetchDiscordConfig();
                fetchStockpiles();
                fetchTemplates();
                fetchItemsConfig();
                
            } else {
                unauthorizedMsg.style.display = 'block';
                adminContent.style.display = 'none';
                showToast("Access Denied. You are not a site administrator.", "error");
            }
        } else {
            globalUser = null;
            loginBtn.style.display = 'inline-flex';
            logoutBtn.style.display = 'none';
            adminContent.style.display = 'none';
            unauthorizedMsg.style.display = 'none';
        }
    } catch (error) {
        console.error("Error in handleSessionState:", error);
        showToast("An internal error occurred loading the dashboard.", "error");
    }
}

function signInWithDiscord() {
    const redirectUrl = encodeURIComponent(window.location.origin + window.location.pathname);
    const discordAuthUrl = `https://discord.com/api/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&redirect_uri=${redirectUrl}&response_type=token&scope=identify%20guilds%20guilds.members.read`;
    window.location.href = discordAuthUrl;
}

function signOut() {
    localStorage.removeItem('custom_discord_token');
    localStorage.removeItem('discord_user');
    window.location.reload();
}

async function fetchUsers() {
    const { data, error } = await supabaseClient
        .from('users')
        .select('*')
        .order('discord_id', { ascending: true });

    if (error) {
        showToast("Error fetching users: " + error.message, "error");
        return;
    }
    
    whitelistData = data || [];
    renderTable(whitelistData);
}

function renderTable(data) {
    const tbody = document.getElementById('usersTableBody');
    tbody.innerHTML = '';

    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 30px; color: var(--text-secondary);">No users found.</td></tr>';
        return;
    }

    let html = '';
    data.forEach(user => {
        let role = user.access_level || 'recruit';
        let badgeClass = 'badge-basic';
        if (role === 'manager' || role === 'admin') badgeClass = 'badge-elevated';
        if (role === 'recruit') badgeClass = 'badge-secondary';
        
        let badgeText = role.charAt(0).toUpperCase() + role.slice(1);
        let avatarHtml = user.avatar_url 
            ? `<img src="${escapeHtml(user.avatar_url)}" style="width:24px; height:24px; border-radius:50%; margin-right:8px; vertical-align:middle;">` 
            : `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="margin-right:8px; vertical-align:middle; color:var(--text-secondary);"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>`;
        let playerName = `<div style="display:flex; align-items:center;">${avatarHtml}${user.name ? escapeHtml(user.name) : '<em style="color:var(--text-secondary)">Unknown</em>'}</div>`;
        
        let statusHtml = '';
        if (user.is_pending) {
            statusHtml = '<span class="badge badge-warning" style="background:#f59e0b; color:#fff;">Pending</span>';
        } else if (user.has_access) {
            statusHtml = '<span class="badge badge-success" style="background:#10b981; color:#fff;">Verified</span>';
        } else {
            statusHtml = '<span class="badge badge-danger" style="background:#ef4444; color:#fff;">Denied</span>';
        }

        let escapedId = escapeHtml(user.discord_id);
        
        let quickAction = '';
        if (user.is_pending) {
            quickAction = `
                <button class="btn btn-success" style="padding: 6px 12px; margin-right: 5px; background: #10b981;" onclick="actionApproveUser('${escapedId}')">✔️ Approve</button>
                <button class="btn btn-danger" style="padding: 6px 12px; margin-right: 5px;" onclick="actionDenyUser('${escapedId}')">❌ Deny</button>
            `;
        } else if (user.has_access) {
            quickAction = `
                <button class="btn btn-danger" style="padding: 6px 12px; margin-right: 5px;" onclick="actionDenyUser('${escapedId}')">Revoke</button>
            `;
        } else {
            quickAction = `
                <button class="btn btn-success" style="padding: 6px 12px; margin-right: 5px; background: #10b981;" onclick="actionApproveUser('${escapedId}')">Approve</button>
            `;
        }

        let row = `<tr>
            <td style="font-family: monospace; color: var(--text-secondary);">${escapedId}</td>
            <td style="font-weight: 500;">${playerName}</td>
            <td><span class="badge ${badgeClass}">${badgeText}</span></td>
            <td>${statusHtml}</td>
            <td style="text-align: right;">
                ${quickAction}
                <button class="btn btn-secondary" style="padding: 6px 12px; margin-right: 5px;" onclick="openEditModal('${escapedId}', '${escapeHtml(user.name || '')}', '${role}', ${user.has_access}, ${user.is_pending})">✏️ Edit</button>
                <button class="btn btn-danger" style="padding: 6px 12px;" onclick="actionDeleteUser('${escapedId}')">🗑️ Remove</button>
            </td>
        </tr>`;
        html += row;
    });
    tbody.innerHTML = html;
}

function filterUsers() {
    const search = document.getElementById('searchInput').value.toLowerCase();
    const filtered = whitelistData.filter(u => {
        return u.discord_id.toLowerCase().includes(search) || 
               (u.name && u.name.toLowerCase().includes(search));
    });
    renderTable(filtered);
}



// Modal Logic
function openAddModal() {
    document.getElementById('modalTitle').innerText = "Add User";
    document.getElementById('inputDiscordId').value = "";
    document.getElementById('inputDiscordId').disabled = false;
    document.getElementById('inputPlayerName').value = "";
    document.getElementById('inputAccessLevel').value = "recruit";
    document.getElementById('inputHasAccess').checked = false;
    document.getElementById('inputIsPending').checked = true;
    document.getElementById('userModal').style.display = 'flex';
}

function openEditModal(discordId, playerName, accessLevel, hasAccess, isPending) {
    document.getElementById('modalTitle').innerText = "Edit User";
    document.getElementById('inputDiscordId').value = discordId;
    document.getElementById('inputDiscordId').disabled = true; // Cannot edit PK
    document.getElementById('inputPlayerName').value = playerName;
    document.getElementById('inputAccessLevel').value = accessLevel;
    document.getElementById('inputHasAccess').checked = !!hasAccess;
    document.getElementById('inputIsPending').checked = !!isPending;
    document.getElementById('userModal').style.display = 'flex';
}

function closeModal(id) {
    document.getElementById(id).style.display = 'none';
}

async function saveUser() {
    const discordId = document.getElementById('inputDiscordId').value.trim();
    const playerName = document.getElementById('inputPlayerName').value.trim();
    const accessLevel = document.getElementById('inputAccessLevel').value;
    const hasAccess = document.getElementById('inputHasAccess').checked;
    const isPending = document.getElementById('inputIsPending').checked;

    if (!discordId) {
        showToast("Discord ID is required.", "error");
        return;
    }

    const isEdit = document.getElementById('inputDiscordId').disabled;

    let payload = {
        discord_id: discordId,
        name: playerName || null,
        access_level: accessLevel,
        has_access: hasAccess,
        is_pending: isPending
    };

    let result;
    if (isEdit) {
        result = await supabaseClient.from('users').update(payload).eq('discord_id', discordId);
    } else {
        result = await supabaseClient.from('users').insert(payload);
    }

    if (result.error) {
        showToast("Error saving user: " + result.error.message, "error");
    } else {
        showToast("User saved successfully.", "success");
        closeModal('userModal');
        fetchUsers();
    }
}

async function actionApproveUser(discordId) {
    const { error } = await supabaseClient.from('users').update({ has_access: true, is_pending: false }).eq('discord_id', discordId);
    if (error) showToast("Error approving user: " + error.message, "error");
    else {
        showToast("User approved.", "success");
        fetchUsers();
    }
}

async function actionDenyUser(discordId) {
    const { error } = await supabaseClient.from('users').update({ has_access: false, is_pending: false }).eq('discord_id', discordId);
    if (error) showToast("Error updating user access: " + error.message, "error");
    else {
        showToast("User access denied/revoked.", "success");
        fetchUsers();
    }
}

async function actionDeleteUser(discordId) {
    let conf = await customConfirm(`Are you sure you want to remove user ${discordId}?`);
    if (!conf) return;

    const { error } = await supabaseClient.from('users').delete().eq('discord_id', discordId);
    
    if (error) {
        showToast("Error removing user: " + error.message, "error");
    } else {
        showToast("User removed successfully.", "success");
        fetchUsers();
    }
}

// Discord Config Logic
async function fetchDiscordConfig() {
    const { data, error } = await supabaseClient.from('discord_config').select('*').eq('id', 1).maybeSingle();
    if (error) {
        if (error.code !== 'PGRST116') { // PGRST116 is no rows returned, which is fine if table empty
            console.error("Error fetching config:", error);
        }
        return;
    }
    
    if (data) {
        document.getElementById('configServerId').value = data.server_id || '';
        document.getElementById('configRoleRecruit').value = data.role_recruit || '';
        document.getElementById('configRoleUser').value = data.role_user || '';
        document.getElementById('configRoleManager').value = data.role_manager || '';
        document.getElementById('configRoleAdmin').value = data.role_admin || '';
    }
}

async function saveDiscordConfig() {
    const serverId = document.getElementById('configServerId').value.trim();
    const roleRecruit = document.getElementById('configRoleRecruit').value.trim();
    const roleUser = document.getElementById('configRoleUser').value.trim();
    const roleManager = document.getElementById('configRoleManager').value.trim();
    const roleAdmin = document.getElementById('configRoleAdmin').value.trim();

    const payload = {
        id: 1,
        server_id: serverId,
        role_recruit: roleRecruit,
        role_user: roleUser,
        role_manager: roleManager,
        role_admin: roleAdmin
    };

    const { error } = await supabaseClient.from('discord_config').upsert(payload);

    if (error) {
        showToast("Error saving Discord config: " + error.message, "error");
    } else {
        showToast("Discord Configuration saved successfully!", "success");
    }
}

// Stockpiles Logic
async function fetchStockpiles() {
    const { data: usersData } = await supabaseClient.from('users').select('discord_id, name, avatar_url');
    globalUsersMap = {};
    if (usersData) {
        usersData.forEach(u => globalUsersMap[u.discord_id] = u);
    }

    const { data, error } = await supabaseClient.from('stockpiles').select('*').order('name', { ascending: true });
    if (error) { showToast("Error fetching stockpiles: " + error.message, "error"); return; }
    stockpilesData = data || [];
    renderStockpilesTable(stockpilesData, globalUsersMap);
}

function renderStockpilesTable(data, uMap = {}) {
    const tbody = document.getElementById('stockpilesTableBody');
    tbody.innerHTML = '';
    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 30px; color: var(--text-secondary);">No stockpiles found.</td></tr>';
        return;
    }

    let html = '';
    data.forEach(sp => {
        let escapedName = escapeHtml(sp.name);
        let escapedDisplayName = escapeHtml(sp.display_name || '');
        let escapedHex = escapeHtml(sp.hex);
        let escapedType = escapeHtml(sp.type);
        let escapedScode = escapeHtml(sp.scode || '');
        
        let scodeBadge = sp.scode ? `<span class="badge badge-elevated">${escapedScode}</span>` : `<span class="badge badge-basic">Public</span>`;
        let displayNameHtml = sp.display_name && sp.display_name !== sp.name ? `<br><small style="color:var(--text-secondary)">Display: ${escapedDisplayName}</small>` : '';
        
        let uploaderStr = "Unknown";
        if (sp.uploader) {
            let u = uMap[sp.uploader];
            if (u) {
                let av = u.avatar_url ? `<img src="${escapeHtml(u.avatar_url)}" style="width:16px; height:16px; border-radius:50%; margin-right:4px; vertical-align:middle;">` : '';
                uploaderStr = `<div style="display:flex; align-items:center;">${av}<span>${escapeHtml(u.name)}</span></div>`;
            } else {
                uploaderStr = escapeHtml(sp.uploader);
            }
        }
        
        let row = `<tr>
            <td style="font-weight: 500;">${escapedName} ${displayNameHtml}</td>
            <td>${escapedHex}</td>
            <td>${escapedType}</td>
            <td>${scodeBadge}</td>
            <td>${uploaderStr}</td>
            <td style="text-align: right;">
                <button class="btn btn-secondary" style="padding: 6px 12px; margin-right: 5px;" onclick="actionEditStockpileDisplayName('${sp.id}', '${escapedDisplayName}')" title="Edit Display Name">✏️ D.Name</button>
                <button class="btn btn-secondary" style="padding: 6px 12px; margin-right: 5px;" onclick="actionEditStockpileActualName('${sp.id}', '${escapedName}')" title="Edit Actual Name">✏️ Name</button>
                <button class="btn btn-danger" style="padding: 6px 12px;" onclick="actionDeleteStockpile('${sp.id}', '${escapedName}')">🗑️ Remove</button>
            </td>
        </tr>`;
        html += row;
    });
    tbody.innerHTML = html;
}

function filterStockpiles() {
    const search = document.getElementById('searchStockpilesInput').value.toLowerCase();
    const filtered = stockpilesData.filter(s => 
        s.name.toLowerCase().includes(search) || 
        (s.display_name && s.display_name.toLowerCase().includes(search)) ||
        s.hex.toLowerCase().includes(search) ||
        s.type.toLowerCase().includes(search)
    );
    renderStockpilesTable(filtered, globalUsersMap);
}

async function actionEditStockpileDisplayName(id, currentName) {
    let newName = prompt(`Modify DISPLAY name for stockpile.\nCurrent: ${currentName}`);
    if (newName === null || newName.trim() === currentName) return;
    
    let conf = await customConfirm(`Are you sure you want to change the display name to "${newName.trim()}"?`);
    if (!conf) return;

    const { error } = await supabaseClient.from('stockpiles').update({ display_name: newName.trim() || null }).eq('id', id);
    if (error) showToast("Error updating display name: " + error.message, "error");
    else {
        showToast("Stockpile display name updated successfully.", "success");
        fetchStockpiles();
    }
}

async function actionEditStockpileActualName(id, currentName) {
    let newName = prompt(`Modify ACTUAL name for stockpile.\nWarning: Changing this can cause confusion for users.\nCurrent: ${currentName}`);
    if (!newName || newName.trim() === "" || newName === currentName) return;
    
    let conf = await customConfirm(`Are you sure you want to change the actual name to "${newName.trim()}"?`);
    if (!conf) return;

    const { error } = await supabaseClient.from('stockpiles').update({ name: newName.trim() }).eq('id', id);
    if (error) showToast("Error updating actual name: " + error.message, "error");
    else {
        showToast("Stockpile actual name updated successfully.", "success");
        fetchStockpiles();
    }
}

async function actionDeleteStockpile(id, name) {
    let conf = await customConfirm(`Are you sure you want to delete stockpile "${name}"?`);
    if (!conf) return;

    const { error } = await supabaseClient.from('stockpiles').delete().eq('id', id);
    if (error) showToast("Error removing stockpile: " + error.message, "error");
    else {
        showToast("Stockpile removed successfully.", "success");
        fetchStockpiles();
    }
}

// Templates Logic
async function fetchTemplates() {
    const { data, error } = await supabaseClient.from('templates').select('*').order('type', { ascending: true });
    if (error) { showToast("Error fetching templates: " + error.message, "error"); return; }
    templatesData = data || [];
    renderTemplatesTable(templatesData);
}

function renderTemplatesTable(data) {
    const tbody = document.getElementById('templatesTableBody');
    tbody.innerHTML = '';
    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align: center; padding: 30px; color: var(--text-secondary);">No validation templates found.</td></tr>';
        return;
    }

    let html = '';
    data.forEach(t => {
        let escapedType = escapeHtml(t.type);
        let itemsStr = Array.isArray(t.items) ? t.items.join(', ') : 'None';
        if (itemsStr.length > 50) itemsStr = itemsStr.substring(0, 50) + '...';
        let escapedItemsStr = escapeHtml(itemsStr);

        let row = `<tr>
            <td style="font-weight: 500;">${escapedType}</td>
            <td style="font-size: 12px; color: var(--text-secondary); max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${Array.isArray(t.items) ? escapeHtml(t.items.join(', ')) : ''}">${escapedItemsStr}</td>
            <td style="text-align: right;">
                <button class="btn btn-secondary" style="padding: 6px 12px; margin-right: 5px;" onclick="openTemplateModal('${escapedType}')">✏️ Edit</button>
                <button class="btn btn-danger" style="padding: 6px 12px;" onclick="actionDeleteTemplate('${escapedType}')">🗑️ Remove</button>
            </td>
        </tr>`;
        html += row;
    });
    tbody.innerHTML = html;
}

function filterTemplates() {
    const search = document.getElementById('searchTemplatesInput').value.toLowerCase();
    const filtered = templatesData.filter(t => t.type.toLowerCase().includes(search));
    renderTemplatesTable(filtered);
}

async function actionDeleteTemplate(type) {
    let conf = await customConfirm(`Are you sure you want to remove validation template "${type}"?`);
    if (!conf) return;

    const { error } = await supabaseClient.from('templates').delete().eq('type', type);
    if (error) showToast("Error removing template: " + error.message, "error");
    else {
        showToast("Template removed successfully.", "success");
        fetchTemplates();
    }
}

function openTemplateModal(type = null) {
    document.getElementById('inputTemplateType').value = type || '';
    document.getElementById('inputTemplateType').disabled = !!type;
    
    if (type) {
        let t = templatesData.find(x => x.type === type);
        document.getElementById('inputTemplateItems').value = t && Array.isArray(t.items) ? t.items.join(', ') : '';
        document.getElementById('templateModalTitle').innerText = 'Edit Template';
    } else {
        document.getElementById('inputTemplateItems').value = '';
        document.getElementById('templateModalTitle').innerText = 'Add Template';
    }
    
    document.getElementById('templateModal').style.display = 'flex';
}

async function saveTemplate() {
    const type = document.getElementById('inputTemplateType').value.trim();
    const itemsRaw = document.getElementById('inputTemplateItems').value;
    
    if (!type) {
        showToast("Template Type is required.", "error");
        return;
    }
    
    let items = itemsRaw.split(',').map(s => s.trim()).filter(s => s.length > 0);
    
    const payload = {
        type: type,
        items: items
    };
    
    const { error } = await supabaseClient.from('templates').upsert(payload);
    
    if (error) {
        showToast("Error saving template: " + error.message, "error");
    } else {
        showToast("Template saved successfully!", "success");
        closeModal('templateModal');
        fetchTemplates();
    }
}

// Helpers
function showToast(message, type = "success") {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    let icon = type === 'error' ? '❌' : type === 'warning' ? '⚠️' : '✅';
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
    container.appendChild(toast);
    
    setTimeout(() => { 
        toast.classList.add('hide'); 
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}

function customConfirm(message) {
    return new Promise((resolve) => {
        const modal = document.getElementById('promptModal');
        document.getElementById('promptMessage').innerText = message;
        modal.style.display = 'flex';
        const confirmBtn = document.getElementById('promptConfirm');
        const cancelBtn = document.getElementById('promptCancel');
        
        const cleanup = () => { 
            modal.style.display = 'none'; 
            confirmBtn.onclick = null; cancelBtn.onclick = null; 
        };
        confirmBtn.onclick = () => { resolve(true); cleanup(); };
        cancelBtn.onclick = () => { resolve(false); cleanup(); };
    });
}

function escapeHtml(text) {
    if (!text) return "";
    return text.toString().replace(/"/g, "&quot;").replace(/'/g, "&#039;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// --- Item Config / Crate Amounts Logic ---
let dirtyItemsConfig = new Set();
let currentItemsConfigSort = { column: 'name', direction: 'asc' };

async function fetchItemsConfig() {
    const { data, error } = await supabaseClient
        .from('item_data')
        .select('*')
        .order('name', { ascending: true });

    if (error) {
        showToast("Error fetching item configuration: " + error.message, "error");
        return;
    }

    itemsConfigData = data || [];
    dirtyItemsConfig.clear();
    filterItemsConfig(); // Re-apply sort/filter when data is fetched
}

function renderItemsConfigTable(data) {
    const tbody = document.getElementById('itemsTableBody');
    tbody.innerHTML = '';

    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align: center; padding: 30px; color: var(--text-secondary);">No items found.</td></tr>';
        return;
    }

    let html = '';
    data.forEach(item => {
        let escapedName = escapeHtml(item.name);
        let escapedCodename = escapeHtml(item.codename);
        let escapedIcon = escapeHtml(item.image || '');
        let crateAmount = item.crate_amount || 1;

        let row = `<tr>
            <td style="font-weight: 500;">${escapedName} <span style="font-size:11px; color:var(--text-secondary);">(${escapedCodename})</span></td>
            <td>
                <input type="text" class="search-input" value="${escapedIcon}" placeholder="Icon URL"
                    oninput="actionUpdateItemConfigLocal('${escapedCodename.replace(/'/g, "\\'")}', 'icon', this.value)"
                    style="width: 100%; padding: 4px; box-sizing: border-box;">
            </td>
            <td>
                <input type="number" class="search-input" value="${crateAmount}" min="1"
                    oninput="actionUpdateItemConfigLocal('${escapedCodename.replace(/'/g, "\\'")}', 'crate', this.value)"
                    style="width: 100%; padding: 4px; box-sizing: border-box; text-align: center;">
            </td>
        </tr>`;
        html += row;
    });
    tbody.innerHTML = html;
}

function filterItemsConfig() {
    const search = document.getElementById('searchItemsInput').value.toLowerCase();
    let filtered = itemsConfigData.filter(i => (i.name || "").toLowerCase().includes(search) || (i.codename || "").toLowerCase().includes(search));
    
    filtered.sort((a, b) => {
        let valA, valB;
        if (currentItemsConfigSort.column === 'name') {
            valA = (a.name || "").toLowerCase();
            valB = (b.name || "").toLowerCase();
        } else if (currentItemsConfigSort.column === 'crate') {
            valA = a.crate_amount || 1;
            valB = b.crate_amount || 1;
        }
        
        if (valA < valB) return currentItemsConfigSort.direction === 'asc' ? -1 : 1;
        if (valA > valB) return currentItemsConfigSort.direction === 'asc' ? 1 : -1;
        
        if (currentItemsConfigSort.column === 'crate') {
            return (a.name || "").toLowerCase().localeCompare((b.name || "").toLowerCase());
        }
        return 0;
    });

    let iconName = document.getElementById('sortIconItemsName');
    let iconCrate = document.getElementById('sortIconItemsCrate');
    if (iconName) iconName.innerText = currentItemsConfigSort.column === 'name' ? (currentItemsConfigSort.direction === 'asc' ? '▲' : '▼') : '';
    if (iconCrate) iconCrate.innerText = currentItemsConfigSort.column === 'crate' ? (currentItemsConfigSort.direction === 'asc' ? '▲' : '▼') : '';

    renderItemsConfigTable(filtered);
}

function actionSortItemsConfig(column) {
    if (currentItemsConfigSort.column === column) {
        currentItemsConfigSort.direction = currentItemsConfigSort.direction === 'asc' ? 'desc' : 'asc';
    } else {
        currentItemsConfigSort.column = column;
        currentItemsConfigSort.direction = 'asc';
    }
    filterItemsConfig();
}

function actionUpdateItemConfigLocal(codename, type, value) {
    let item = itemsConfigData.find(i => i.codename === codename);
    if (!item) return;

    if (type === 'icon') {
        item.image = value.trim();
    } else if (type === 'crate') {
        let val = parseInt(value, 10);
        item.crate_amount = (isNaN(val) || val < 1) ? 1 : val;
    }

    dirtyItemsConfig.add(codename);
}

async function saveAllItemsConfig() {
    if (dirtyItemsConfig.size === 0) {
        showToast("No changes to save.", "info");
        return;
    }

    const btnElem = document.getElementById('saveAllItemsBtn');
    let originalHtml = "";
    if (btnElem) {
        originalHtml = btnElem.innerHTML;
        btnElem.innerHTML = "⏳ Saving...";
        btnElem.disabled = true;
    }

    let updates = [];
    dirtyItemsConfig.forEach(codename => {
        let item = itemsConfigData.find(i => i.codename === codename);
        if (item) {
            updates.push({
                codename: item.codename,
                name: item.name,
                image: item.image || null,
                crate_amount: item.crate_amount,
                ItemCategory: item.ItemCategory || null
            });
        }
    });

    const { error } = await supabaseClient.from('item_data').upsert(updates, { onConflict: 'codename' });

    if (btnElem) {
        btnElem.innerHTML = originalHtml;
        btnElem.disabled = false;
    }

    if (error) {
        console.error("Error saving item config:", error);
        showToast("Failed to save item config: " + error.message, "error");
    } else {
        showToast(`Successfully updated ${updates.length} items.`, "success");
        dirtyItemsConfig.clear();
    }
}

