const url = 'https://ycvoizbvjmibqklyfhfx.supabase.co';
const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inljdm9pemJ2am1pYnFrbHlmaGZ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkzMDQ2OTMsImV4cCI6MjA5NDg4MDY5M30.2sT0BrwOjR5LUzlF4uEkhjdrcTUOG6t4zrWNfMABIls';

async function check() {
    const res = await fetch(`${url}/rest/v1/item_data?select=name,codename,image,crate_amount`, {
        headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });
    const data = await res.json();
    
    const item = data.find(i => i.name && i.name.includes('Officialis'));
    console.log("Officialis Attire data:");
    console.log(JSON.stringify(item, null, 2));
    
    const officer = data.find(i => i.codename === 'OfficerUniformW');
    if (officer && officer.name !== item?.name) {
        console.log("OfficerUniformW data:");
        console.log(JSON.stringify(officer, null, 2));
    }
}

check().catch(console.error);
