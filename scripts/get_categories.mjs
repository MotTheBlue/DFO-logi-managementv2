const url = 'https://ycvoizbvjmibqklyfhfx.supabase.co';
const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inljdm9pemJ2am1pYnFrbHlmaGZ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkzMDQ2OTMsImV4cCI6MjA5NDg4MDY5M30.2sT0BrwOjR5LUzlF4uEkhjdrcTUOG6t4zrWNfMABIls';

async function check() {
    const res = await fetch(`${url}/rest/v1/item_data?select=ItemCategory`, {
        headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });
    const data = await res.json();
    const cats = [...new Set(data.map(i => i.ItemCategory))].sort();
    console.log("All distinct ItemCategory values:");
    console.log(JSON.stringify(cats, null, 2));
}

check().catch(console.error);
