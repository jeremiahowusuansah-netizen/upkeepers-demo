// Waar de echte basis staat. Beide waarden staan in Supabase onder Project Settings, API Keys.
// De publishable key (begint met sb_publishable_) is bedoeld voor de app en mag openbaar zijn;
// de regels in de database (RLS) bepalen wat ermee kan. Zet hier NOOIT de secret key (sb_secret_).
// Leeg = de app draait als prototype met voorbeeldgegevens.
window.UPK_CONFIG = {
  url: 'https://esbucoplmfznsrqwkizb.supabase.co',
  sleutel: 'sb_publishable_AxTqMGwbLPS7Kl0w4ADtFw_ixMCPrWh'
};
