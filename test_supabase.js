import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// Extract keys from SupabaseClient.js
const content = fs.readFileSync(path.join(process.cwd(), 'scripts', 'api', 'SupabaseClient.js'), 'utf8');
const matchUrl = content.match(/const SUPABASE_URL = '(.*?)';/);
const matchKey = content.match(/const SUPABASE_ANON_KEY = '(.*?)';/);

if (matchUrl && matchKey) {
    const supabase = createClient(matchUrl[1], matchKey[1]);
    supabase.from('item_data').select('*').limit(1).then(res => {
        console.log("DB RESULT:", JSON.stringify(res, null, 2));
    });
} else {
    console.log("Failed to extract keys");
}
