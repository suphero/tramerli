// Tek kaynak: kanonik site URL'i. metadataBase, sitemap, robots ve JSON-LD
// hepsi buradan beslenir ki domain bir yerde değişirse tek noktadan güncellensin.
export const SITE_URL = "https://tramerli.com";
export const SITE_NAME = "Tramerli";

// Araç verisinin kapsadığı yıl aralığı. Sitemap shard'ları, index ve hub'lar
// bu tek kaynaktan beslenir (tek tek hardcode'lamak yerine — yıl rollover'ında drift olmasın).
export const FIRST_YEAR = 2005;
export const LAST_YEAR = 2026;
