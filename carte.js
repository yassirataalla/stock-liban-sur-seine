// Carte du restaurant (source : libansurseine.com/menu, novembre 2026)
export const CATEGORIES = ["Entrées froides", "Entrées chaudes", "Plats", "Mezzés", "Menu enfant", "Sandwichs", "Desserts", "Boissons sans alcool", "Thé et café", "Apéritifs et digestifs", "Vins", "Services"];
export const CARTE = [
{
"id": "m_entrees-froi_houmous-pesto",
"categorie": "Entrées froides",
"designation": "Houmous pesto",
"description": "Purée de pois chiches au pesto de basilic, crème de sésame, citron et huile d’olive.",
"pu": 10.99,
"tva": 10
},
{
"id": "m_entrees-froi_houmous-chlorophylle-epinard",
"categorie": "Entrées froides",
"designation": "Houmous chlorophylle / épinard",
"description": "Purée de pois chiches et d’épinards, crème de sésame, citron et huile d’olive.",
"pu": 10.99,
"tva": 10
},
{
"id": "m_entrees-froi_houmous-a-lavocat",
"categorie": "Entrées froides",
"designation": "Houmous à l’avocat",
"description": "Purée de pois chiches et d’avocat, crème de sésame, citron et huile d’olive.",
"pu": 10.99,
"tva": 10
},
{
"id": "m_entrees-froi_tomates-montagne",
"categorie": "Entrées froides",
"designation": "Tomates Montagne",
"description": "Tomates avec sauce à l’ail et huile d’olive.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-froi_chankliche",
"categorie": "Entrées froides",
"designation": "Chankliche",
"description": "Fromage frais avec oignons et persil.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-froi_mouhamara",
"categorie": "Entrées froides",
"designation": "Mouhamara",
"description": "Poivrons rouges grillés, noix concassées, oignons, ail, sauce tomate et épices.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-froi_labneh-btoum",
"categorie": "Entrées froides",
"designation": "Labneh Btoum",
"description": "Fromage blanc à l’ail et à la menthe.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-froi_moussaka",
"categorie": "Entrées froides",
"designation": "Moussaka",
"description": "Aubergines au four, poivrons rouges, sauce tomate et pois chiches.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-froi_warak-enab",
"categorie": "Entrées froides",
"designation": "Warak énab",
"description": "Feuilles de vigne farcies au riz, tomates, persil et oignons, cuisinées au citron et à l’huile d’olive.",
"pu": 7.5,
"tva": 10
},
{
"id": "m_entrees-froi_moutabal-de-betterave",
"categorie": "Entrées froides",
"designation": "Moutabal de betterave",
"description": "Purée de betterave à la crème de sésame, citron et huile d’olive.",
"pu": 7.5,
"tva": 10
},
{
"id": "m_entrees-froi_salade-du-moine",
"categorie": "Entrées froides",
"designation": "Salade du Moine",
"description": "Aubergines grillées, tomates, oignons, poivrons et persil, citron, huile d’olive et mélasse de grenade.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-froi_moutabal",
"categorie": "Entrées froides",
"designation": "Moutabal",
"description": "Aubergines, crème de sésame, citron, huile d’olive.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-froi_houmous",
"categorie": "Entrées froides",
"designation": "Houmous",
"description": "Pois chiches, crème de sésame, citron, huile d’olive.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-froi_fattouche",
"categorie": "Entrées froides",
"designation": "Fattouche",
"description": "Salade de crudités du marché, huile d’olive, citron et sumac, avec pain.",
"pu": 8.5,
"tva": 10
},
{
"id": "m_entrees-froi_taboule",
"categorie": "Entrées froides",
"designation": "Taboulé",
"description": "Persil, tomates, menthe, oignons, blé concassé, citron.",
"pu": 7.5,
"tva": 10
},
{
"id": "m_entrees-chau_frites",
"categorie": "Entrées chaudes",
"designation": "Frites",
"description": "Pommes de terre faites maison.",
"pu": 4.5,
"tva": 10
},
{
"id": "m_entrees-chau_riz",
"categorie": "Entrées chaudes",
"designation": "Riz",
"description": "Riz basmati à la vapeur, parfumé aux épices orientales.",
"pu": 4.5,
"tva": 10
},
{
"id": "m_entrees-chau_bourghol",
"categorie": "Entrées chaudes",
"designation": "Bourghol",
"description": "Blé concassé cuit et assaisonné à l’huile d’olive.",
"pu": 4.5,
"tva": 10
},
{
"id": "m_entrees-chau_soupe-de-lentilles",
"categorie": "Entrées chaudes",
"designation": "Soupe de lentilles",
"description": "Soupe de lentilles corail avec pain croustillant.",
"pu": 6.9,
"tva": 10
},
{
"id": "m_entrees-chau_jawaneh-poulet",
"categorie": "Entrées chaudes",
"designation": "Jawaneh poulet",
"description": "Ailes de poulet marinées au citron et à la coriandre, grillées au four.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-chau_saucisses-soujouk",
"categorie": "Entrées chaudes",
"designation": "Saucisses Soujouk",
"description": "Saucisses de bœuf, citron, tomates, oignons et épices.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-chau_batata-harra",
"categorie": "Entrées chaudes",
"designation": "Batata Harra",
"description": "Pommes de terre épicées, ail, citron, coriandre et épices.",
"pu": 6.9,
"tva": 10
},
{
"id": "m_entrees-chau_arayes-viande",
"categorie": "Entrées chaudes",
"designation": "Arayes viande",
"description": "Pain libanais farci de viande hachée, persil et oignons.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-chau_houmous-b-lahme",
"categorie": "Entrées chaudes",
"designation": "Houmous B Lahmé",
"description": "Houmous recouvert de viande hachée et de pignons de pin.",
"pu": 10.9,
"tva": 10
},
{
"id": "m_entrees-chau_halloumi-grille",
"categorie": "Entrées chaudes",
"designation": "Halloumi grillé",
"description": "Fromage halloumi grillé aux herbes.",
"pu": 8.9,
"tva": 10
},
{
"id": "m_entrees-chau_kellage-fromage",
"categorie": "Entrées chaudes",
"designation": "Kellage fromage",
"description": "Pain libanais farci au fromage.",
"pu": 8.5,
"tva": 10
},
{
"id": "m_entrees-chau_rikakat-de-fromage",
"categorie": "Entrées chaudes",
"designation": "Rikakat de fromage",
"description": "4 feuilles de brick farcies de fromage.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-chau_falafels",
"categorie": "Entrées chaudes",
"designation": "Falafels",
"description": "4 boulettes de fèves et pois chiches, sauce au sésame.",
"pu": 7.5,
"tva": 10
},
{
"id": "m_entrees-chau_fatayer",
"categorie": "Entrées chaudes",
"designation": "Fatayer",
"description": "4 beignets d’épinards frais à la mélasse de grenade.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-chau_samboussek-fromage",
"categorie": "Entrées chaudes",
"designation": "Samboussek fromage",
"description": "4 petits pâtés farcis de fromage et d’herbes.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-chau_samboussek-viande",
"categorie": "Entrées chaudes",
"designation": "Samboussek viande",
"description": "4 petits pâtés farcis de viande hachée, oignons et pignons.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-chau_baalbakieh",
"categorie": "Entrées chaudes",
"designation": "Baalbakieh",
"description": "4 petits beignets libanais à la viande hachée, oignons et pignons de pin.",
"pu": 7.9,
"tva": 10
},
{
"id": "m_entrees-chau_kebbe-boulettes",
"categorie": "Entrées chaudes",
"designation": "Kebbé boulettes",
"description": "4 boulettes de blé concassé farcies de viande hachée et pignons de pin.",
"pu": 8.9,
"tva": 10
},
{
"id": "m_plats_assiette-viande-mix",
"categorie": "Plats",
"designation": "Assiette viande mix",
"description": "2 brochettes de taouk, 2 de kafta, 2 d’agneau et chawarma de poulet, avec riz, boulgour et fattouche.",
"pu": 68.9,
"tva": 10
},
{
"id": "m_plats_brochettes-de-viande",
"categorie": "Plats",
"designation": "Brochettes de viande",
"description": "2 brochettes de filet de bœuf marinées et grillées, recette du chef.",
"pu": 22.9,
"tva": 10
},
{
"id": "m_plats_brochettes-kafta",
"categorie": "Plats",
"designation": "Brochettes kafta",
"description": "2 brochettes de viande hachée au persil, oignons et épices.",
"pu": 15.9,
"tva": 10
},
{
"id": "m_plats_gigot-dagneau",
"categorie": "Plats",
"designation": "Gigot d’agneau",
"description": "2 brochettes d’agneau à la libanaise, recette du chef.",
"pu": 17.5,
"tva": 10
},
{
"id": "m_plats_chawarma-buf",
"categorie": "Plats",
"designation": "Chawarma bœuf",
"description": "Émincés de bœuf marinés aux épices.",
"pu": 16.9,
"tva": 10
},
{
"id": "m_plats_chawarma-poulet",
"categorie": "Plats",
"designation": "Chawarma poulet",
"description": "Émincés de blanc de poulet marinés aux épices.",
"pu": 15.9,
"tva": 10
},
{
"id": "m_plats_chiche-taouk",
"categorie": "Plats",
"designation": "Chiche taouk",
"description": "2 brochettes de filet de poulet mariné au citron, à l’huile d’olive et à l’ail.",
"pu": 15.9,
"tva": 10
},
{
"id": "m_plats_assiette-liban-sur-seine",
"categorie": "Plats",
"designation": "Assiette Liban sur Seine",
"description": "Houmous, moutabal, taboulé, kebbé, samboussek viande et rikakat au fromage, avec 2 brochettes (kafta ou taouk).",
"pu": 23.9,
"tva": 10
},
{
"id": "m_plats_assiette-citadelle-tripoli",
"categorie": "Plats",
"designation": "Assiette Citadelle Tripoli",
"description": "Taboulé, houmous, caviar d’aubergine, kebbé, samboussek viande, rikakat fromage, baalbakieh.",
"pu": 15.9,
"tva": 10
},
{
"id": "m_plats_assiette-vegetarienne",
"categorie": "Plats",
"designation": "Assiette végétarienne",
"description": "Taboulé, houmous, feuille de vigne, fatayer aux épinards, samboussek fromage, falafel.",
"pu": 15.9,
"tva": 10
},
{
"id": "m_mezzes_mezze-12-plats-4-personnes",
"categorie": "Mezzés",
"designation": "Mezzé 12 plats (4 personnes)",
"description": "6 froids et 6 chauds, sélection du chef.",
"pu": 86.0,
"tva": 10
},
{
"id": "m_mezzes_mezze-10-plats-3-personnes",
"categorie": "Mezzés",
"designation": "Mezzé 10 plats (3 personnes)",
"description": "5 froids et 5 chauds, sélection du chef.",
"pu": 64.5,
"tva": 10
},
{
"id": "m_mezzes_mezze-8-plats-2-personnes",
"categorie": "Mezzés",
"designation": "Mezzé 8 plats (2 personnes)",
"description": "4 froids et 4 chauds, sélection du chef.",
"pu": 43.0,
"tva": 10
},
{
"id": "m_menu-enfant_menu-enfant-jusqua-12-ans",
"categorie": "Menu enfant",
"designation": "Menu enfant (jusqu’à 12 ans)",
"description": "Plat au choix, boisson et une boule de glace.",
"pu": 12.0,
"tva": 10
},
{
"id": "m_sandwichs_sandwich-frites",
"categorie": "Sandwichs",
"designation": "Sandwich frites",
"description": "Frites maison, sauce à l’ail et salade.",
"pu": 5.5,
"tva": 10
},
{
"id": "m_sandwichs_sandwich-soujouk",
"categorie": "Sandwichs",
"designation": "Sandwich Soujouk",
"description": "Saucisses, tomates, cornichons et crème de sésame.",
"pu": 7.5,
"tva": 10
},
{
"id": "m_sandwichs_sandwich-chawarma-viande",
"categorie": "Sandwichs",
"designation": "Sandwich chawarma viande",
"description": "Viande, tomates, cornichons et crème de sésame.",
"pu": 8.5,
"tva": 10
},
{
"id": "m_sandwichs_sandwich-chawarma-poulet",
"categorie": "Sandwichs",
"designation": "Sandwich chawarma poulet",
"description": "Poulet, frites, cornichons et sauce à l’ail.",
"pu": 7.5,
"tva": 10
},
{
"id": "m_sandwichs_sandwich-kafta",
"categorie": "Sandwichs",
"designation": "Sandwich kafta",
"description": "Viande hachée, frites, cornichons, tomates, oignons, persil et crème de sésame.",
"pu": 7.5,
"tva": 10
},
{
"id": "m_sandwichs_sandwich-taouk",
"categorie": "Sandwichs",
"designation": "Sandwich taouk",
"description": "Poulet, frites, cornichons et sauce à l’ail.",
"pu": 7.5,
"tva": 10
},
{
"id": "m_sandwichs_sandwich-falafel",
"categorie": "Sandwichs",
"designation": "Sandwich falafel",
"description": "Oignons, menthe, salade, tomates et crème de sésame.",
"pu": 7.5,
"tva": 10
},
{
"id": "m_desserts_cafe-gourmand",
"categorie": "Desserts",
"designation": "Café gourmand",
"description": "Café servi avec une sélection de douceurs.",
"pu": 12.0,
"tva": 10
},
{
"id": "m_desserts_salade-de-fruits",
"categorie": "Desserts",
"designation": "Salade de fruits",
"description": "Fruits frais de saison.",
"pu": 6.5,
"tva": 10
},
{
"id": "m_desserts_glace-2-boules",
"categorie": "Desserts",
"designation": "Glace (2 boules)",
"description": "Chocolat, vanille, citron ou fraise.",
"pu": 6.5,
"tva": 10
},
{
"id": "m_desserts_maamoul-libanais-2-pieces",
"categorie": "Desserts",
"designation": "Maamoul libanais (2 pièces)",
"description": "Petits gâteaux aux dattes, noix ou pistaches, à la fleur d’oranger.",
"pu": 7.0,
"tva": 10
},
{
"id": "m_desserts_namoura-2-pieces",
"categorie": "Desserts",
"designation": "Namoura (2 pièces)",
"description": "Gâteau moelleux de semoule à l’eau de rose et fleur d’oranger, garni d’amandes.",
"pu": 7.0,
"tva": 10
},
{
"id": "m_desserts_mouhallabie",
"categorie": "Desserts",
"designation": "Mouhallabié",
"description": "Flan libanais au lait parfumé à la fleur d’oranger, sirop de sucre.",
"pu": 6.0,
"tva": 10
},
{
"id": "m_desserts_baklawa-2-pieces",
"categorie": "Desserts",
"designation": "Baklawa (2 pièces)",
"description": "Pâtisseries fourrées à la pistache.",
"pu": 6.0,
"tva": 10
},
{
"id": "m_boissons-san_cocktail-sans-alcool",
"categorie": "Boissons sans alcool",
"designation": "Cocktail sans alcool",
"description": "Mojito, planteur, mai tai ou piña colada.",
"pu": 6.5,
"tva": 10
},
{
"id": "m_boissons-san_citronnade-maison",
"categorie": "Boissons sans alcool",
"designation": "Citronnade maison",
"description": "33 cl.",
"pu": 7.0,
"tva": 10
},
{
"id": "m_boissons-san_ayran",
"categorie": "Boissons sans alcool",
"designation": "Ayran",
"description": "33 cl.",
"pu": 6.5,
"tva": 10
},
{
"id": "m_boissons-san_sirop-libanais",
"categorie": "Boissons sans alcool",
"designation": "Sirop libanais",
"description": "",
"pu": 5.0,
"tva": 10
},
{
"id": "m_boissons-san_eau-plate",
"categorie": "Boissons sans alcool",
"designation": "Eau plate",
"description": "50 cl.",
"pu": 4.5,
"tva": 10
},
{
"id": "m_boissons-san_eau-petillante",
"categorie": "Boissons sans alcool",
"designation": "Eau pétillante",
"description": "33 cl.",
"pu": 4.5,
"tva": 10
},
{
"id": "m_boissons-san_soda",
"categorie": "Boissons sans alcool",
"designation": "Soda",
"description": "Coca, Fanta, Coca zéro, Sprite ou Orangina, 33 cl.",
"pu": 4.5,
"tva": 10
},
{
"id": "m_the-et-cafe_cafe-facon-libanaise",
"categorie": "Thé et café",
"designation": "Café (façon libanaise)",
"description": "",
"pu": 3.0,
"tva": 10
},
{
"id": "m_the-et-cafe_espresso",
"categorie": "Thé et café",
"designation": "Espresso",
"description": "",
"pu": 2.5,
"tva": 10
},
{
"id": "m_the-et-cafe_espresso-double",
"categorie": "Thé et café",
"designation": "Espresso double",
"description": "",
"pu": 5.0,
"tva": 10
},
{
"id": "m_the-et-cafe_cappuccino",
"categorie": "Thé et café",
"designation": "Cappuccino",
"description": "",
"pu": 5.0,
"tva": 10
},
{
"id": "m_the-et-cafe_cafe-blanc",
"categorie": "Thé et café",
"designation": "Café blanc",
"description": "Eau de fleur d’oranger chaude.",
"pu": 3.0,
"tva": 10
},
{
"id": "m_the-et-cafe_the-dammann",
"categorie": "Thé et café",
"designation": "Thé Dammann",
"description": "",
"pu": 4.5,
"tva": 10
},
{
"id": "m_the-et-cafe_infusion-libanaise",
"categorie": "Thé et café",
"designation": "Infusion libanaise",
"description": "",
"pu": 5.9,
"tva": 10
},
{
"id": "m_the-et-cafe_sahleb",
"categorie": "Thé et café",
"designation": "Sahleb",
"description": "",
"pu": 6.5,
"tva": 10
},
{
"id": "m_aperitifs-et_cocktail-avec-alcool",
"categorie": "Apéritifs et digestifs",
"designation": "Cocktail avec alcool",
"description": "Mojito, planteur, mai tai ou piña colada.",
"pu": 8.5,
"tva": 20
},
{
"id": "m_aperitifs-et_biere-libanaise",
"categorie": "Apéritifs et digestifs",
"designation": "Bière libanaise",
"description": "33 cl.",
"pu": 6.0,
"tva": 20
},
{
"id": "m_aperitifs-et_kir-libanais",
"categorie": "Apéritifs et digestifs",
"designation": "Kir libanais",
"description": "12,5 cl.",
"pu": 5.5,
"tva": 20
},
{
"id": "m_aperitifs-et_arak",
"categorie": "Apéritifs et digestifs",
"designation": "Arak",
"description": "2 cl.",
"pu": 5.5,
"tva": 20
},
{
"id": "m_aperitifs-et_martini-rouge-ou-blanc",
"categorie": "Apéritifs et digestifs",
"designation": "Martini rouge ou blanc",
"description": "5 cl.",
"pu": 5.5,
"tva": 20
},
{
"id": "m_aperitifs-et_vodka",
"categorie": "Apéritifs et digestifs",
"designation": "Vodka",
"description": "4 cl.",
"pu": 5.5,
"tva": 20
},
{
"id": "m_aperitifs-et_gin",
"categorie": "Apéritifs et digestifs",
"designation": "Gin",
"description": "4 cl.",
"pu": 5.5,
"tva": 20
},
{
"id": "m_aperitifs-et_whisky",
"categorie": "Apéritifs et digestifs",
"designation": "Whisky",
"description": "4 cl.",
"pu": 6.0,
"tva": 20
},
{
"id": "m_aperitifs-et_whisky-superieur",
"categorie": "Apéritifs et digestifs",
"designation": "Whisky supérieur",
"description": "4 cl.",
"pu": 8.0,
"tva": 20
},
{
"id": "m_aperitifs-et_coupe-de-champagne",
"categorie": "Apéritifs et digestifs",
"designation": "Coupe de champagne",
"description": "12,5 cl.",
"pu": 13.0,
"tva": 20
},
{
"id": "m_aperitifs-et_bouteille-de-champagne",
"categorie": "Apéritifs et digestifs",
"designation": "Bouteille de champagne",
"description": "75 cl.",
"pu": 99.99,
"tva": 20
},
{
"id": "m_aperitifs-et_cidre-brut",
"categorie": "Apéritifs et digestifs",
"designation": "Cidre brut",
"description": "75 cl.",
"pu": 12.5,
"tva": 20
},
{
"id": "m_aperitifs-et_get-27-get-31",
"categorie": "Apéritifs et digestifs",
"designation": "Get 27 / Get 31",
"description": "4 cl.",
"pu": 8.5,
"tva": 20
},
{
"id": "m_aperitifs-et_cognac",
"categorie": "Apéritifs et digestifs",
"designation": "Cognac",
"description": "4 cl.",
"pu": 8.5,
"tva": 20
},
{
"id": "m_aperitifs-et_baileys",
"categorie": "Apéritifs et digestifs",
"designation": "Baileys",
"description": "4 cl.",
"pu": 8.5,
"tva": 20
},
{
"id": "m_aperitifs-et_calvados",
"categorie": "Apéritifs et digestifs",
"designation": "Calvados",
"description": "4 cl.",
"pu": 9.0,
"tva": 20
},
{
"id": "m_vins_kefraya-les-breteches-rouge-liban",
"categorie": "Vins",
"designation": "Kefraya Les Bretèches rouge, Liban",
"description": "75 cl.",
"pu": 36.0,
"tva": 20
},
{
"id": "m_vins_ixsir-altitude-rouge-liban",
"categorie": "Vins",
"designation": "Ixsir Altitude rouge, Liban",
"description": "75 cl.",
"pu": 45.0,
"tva": 20
},
{
"id": "m_vins_gigondas",
"categorie": "Vins",
"designation": "Gigondas",
"description": "75 cl.",
"pu": 41.0,
"tva": 20
},
{
"id": "m_vins_montagne-saint-emilion",
"categorie": "Vins",
"designation": "Montagne Saint-Émilion",
"description": "75 cl.",
"pu": 38.0,
"tva": 20
},
{
"id": "m_vins_kefraya-les-breteches-blanc-liban",
"categorie": "Vins",
"designation": "Kefraya Les Bretèches blanc, Liban",
"description": "75 cl.",
"pu": 32.0,
"tva": 20
},
{
"id": "m_vins_ixsir-altitude-blanc-liban",
"categorie": "Vins",
"designation": "Ixsir Altitude blanc, Liban",
"description": "75 cl.",
"pu": 32.0,
"tva": 20
},
{
"id": "m_vins_petit-chablis",
"categorie": "Vins",
"designation": "Petit Chablis",
"description": "75 cl.",
"pu": 36.0,
"tva": 20
},
{
"id": "m_vins_sancerre",
"categorie": "Vins",
"designation": "Sancerre",
"description": "75 cl.",
"pu": 36.0,
"tva": 20
},
{
"id": "m_vins_kefraya-rose-liban",
"categorie": "Vins",
"designation": "Kefraya rosé, Liban",
"description": "75 cl.",
"pu": 32.0,
"tva": 20
},
{
"id": "m_vins_rose-de-ksara-liban",
"categorie": "Vins",
"designation": "Rosé de Ksara, Liban",
"description": "75 cl.",
"pu": 24.0,
"tva": 20
},
{
"id": "m_vins_ksara-sunset-liban",
"categorie": "Vins",
"designation": "Ksara Sunset, Liban",
"description": "75 cl.",
"pu": 26.5,
"tva": 20
},
{
"id": "m_vins_ksara-gris-de-gris-liban",
"categorie": "Vins",
"designation": "Ksara Gris de Gris, Liban",
"description": "75 cl.",
"pu": 26.0,
"tva": 20
},
{
"id": "m_vins_pichet-vin-libanais-25-cl",
"categorie": "Vins",
"designation": "Pichet vin libanais 25 cl",
"description": "Rouge, blanc ou rosé.",
"pu": 7.5,
"tva": 20
},
{
"id": "m_vins_pichet-vin-francais-50-cl",
"categorie": "Vins",
"designation": "Pichet vin français 50 cl",
"description": "Rouge, blanc ou rosé.",
"pu": 10.0,
"tva": 20
},
{
"id": "m_services_livraison",
"categorie": "Services",
"designation": "Livraison",
"description": "",
"pu": 20.0,
"tva": 10
},
{
"id": "m_services_sachet-de-pain",
"categorie": "Services",
"designation": "Sachet de pain",
"description": "",
"pu": 0,
"tva": 10
}
];
