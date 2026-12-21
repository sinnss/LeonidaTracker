// 🌍 LeonidaTracker — Moteur Multilingue (7 langues : FR, EN, ES, DE, IT, PT, TR)
// Traduction instantanée & réversible (sans perte) de toute l'interface + synchronisation Coach IA.
window.LeonidaI18n = (() => {
  const STORE_KEY = 'leonida-lang-v1';

  const LANGS = [
    { code: 'fr', flag: '🇫🇷', name: 'Français', short: 'FR' },
    { code: 'en', flag: '🇬🇧', name: 'English', short: 'EN' },
    { code: 'es', flag: '🇪🇸', name: 'Español', short: 'ES' },
    { code: 'de', flag: '🇩🇪', name: 'Deutsch', short: 'DE' },
    { code: 'it', flag: '🇮🇹', name: 'Italiano', short: 'IT' },
    { code: 'pt', flag: '🇵🇹', name: 'Português', short: 'PT' },
    { code: 'tr', flag: '🇹🇷', name: 'Türkçe', short: 'TR' },
  ];

  // Compact dictionary: French exact string -> [en, es, de, it, pt, tr]
  const MAP = {
    // Topbar & Header
    'LeonidaTracker — Suivi 100 % & Platine': [
      'LeonidaTracker — 100% & Platinum Tracker',
      'LeonidaTracker — Seguimiento 100 % y Platino',
      'LeonidaTracker — 100% & Platin Tracker',
      'LeonidaTracker — Tracciamento 100% e Platino',
      'LeonidaTracker — Progresso 100% e Platina',
      'LeonidaTracker — %100 ve Platin Takipçisi',
    ],
    '🔒 Lecture seule': ['🔒 Read-only', '🔒 Solo lectura', '🔒 Schreibgeschützt', '🔒 Sola lettura', '🔒 Somente leitura', '🔒 Salt okunur'],
    '🤖 Coach IA': ['🤖 AI Coach', '🤖 Coach IA', '🤖 KI-Coach', '🤖 Coach IA', '🤖 Coach IA', '🤖 YZ Koçu'],
    '⏱️ Chrono': ['⏱️ Timer', '⏱️ Crono', '⏱️ Timer', '⏱️ Timer', '⏱️ Cronô.', '⏱️ Sayaç'],
    '📸 Carte PNG': ['📸 PNG Card', '📸 Tarjeta PNG', '📸 PNG-Karte', '📸 Scheda PNG', '📸 Card PNG', '📸 PNG Kart'],
    '⚖️ Comparer': ['⚖️ Compare', '⚖️ Comparar', '⚖️ Vergleichen', '⚖️ Confronta', '⚖️ Comparar', '⚖️ Karşılaştır'],
    '📡 Synchro PS5': ['📡 PS5 Sync', '📡 Sincro PS5', '📡 PS5-Sync', '📡 Sincro PS5', '📡 Sinc. PS5', '📡 PS5 Eşitle'],
    '⚙️ Options': ['⚙️ Settings', '⚙️ Opciones', '⚙️ Optionen', '⚙️ Opzioni', '⚙️ Opções', '⚙️ Ayarlar'],
    'Aucune save déchiffrée': ['No decrypted save', 'Sin partida descifrada', 'Kein entschlüsselter Spielstand', 'Nessun salvataggio decifrato', 'Nenhum save descriptografado', 'Çözülmüş kayıt yok'],
    'Analyse de ta sauvegarde GTA VI en cours…': ['Analyzing your GTA VI save…', 'Analizando tu partida de GTA VI…', 'Analysiere deinen GTA VI Spielstand…', 'Analisi del salvataggio GTA VI in corso…', 'Analisando seu save de GTA VI…', 'GTA VI kaydın analiz ediliyor…'],
    'Chargement de ta sauvegarde PS5…': ['Loading your PS5 save…', 'Cargando tu partida de PS5…', 'Lade deinen PS5-Spielstand…', 'Caricamento salvataggio PS5…', 'Carregando seu save de PS5…', 'PS5 kaydın yükleniyor…'],

    // Main Navigation Tabs
    '📋 Checklist 100 %': ['📋 100% Checklist', '📋 Lista 100 %', '📋 100%-Checkliste', '📋 Checklist 100%', '📋 Checklist 100%', '📋 %100 Listesi'],
    '🗺️ Carte de Leonida': ['🗺️ Leonida Map', '🗺️ Mapa de Leonida', '🗺️ Leonida-Karte', '🗺️ Mappa di Leonida', '🗺️ Mapa de Leonida', '🗺️ Leonida Haritası'],
    '🏆 QG Platine': ['🏆 Platinum HQ', '🏆 Cuartel Platino', '🏆 Platin-HQ', '🏆 HQ Platino', '🏆 QG Platina', '🏆 Platin Merkezi'],
    '📈 Évolution & Plan': ['📈 Progress & Plan', '📈 Evolución y Plan', '📈 Verlauf & Plan', '📈 Evoluzione e Piano', '📈 Evolução e Plano', '📈 İlerleme & Plan'],
    '🎯 Défis & Guides': ['🎯 Challenges & Guides', '🎯 Desafíos y Guías', '🎯 Herausforderungen', '🎯 Sfide e Guide', '🎯 Desafios e Guias', '🎯 Mücadeleler & Rehber'],
    '🧩 Missions annexes': ['🧩 Side Missions', '🧩 Misiones secundarias', '🧩 Nebenmissionen', '🧩 Missioni secondarie', '🧩 Missões secundárias', '🧩 Yan Görevler'],
    '💰 Braquages & Gangs': ['💰 Heists & Gangs', '💰 Atracos y Bandas', '💰 Raubüberfälle & Gangs', '💰 Rapine e Gang', '💰 Assaltos e Gangues', '💰 Soygunlar & Çeteler'],
    '🏁 Activités & Cascades': ['🏁 Activities & Stunts', '🏁 Actividades y Acrobacias', '🏁 Aktivitäten & Stunts', '🏁 Attività e Acrobazie', '🏁 Atividades e Acrobacias', '🏁 Aktiviteler & Dublörlük'],
    '🐾 Collectibles & Compendiums': ['🐾 Collectibles & Compendium', '🐾 Coleccionables y Compendio', '🐾 Sammelobjekte & Kompendium', '🐾 Collezionabili e Compendio', '🐾 Colecionáveis e Compêndio', '🐾 Koleksiyonlar & Ansiklopedi'],
    '🏎️ Garage & Arsenal': ['🏎️ Garage & Arsenal', '🏎️ Garaje y Arsenal', '🏎️ Garage & Arsenal', '🏎️ Garage e Arsenale', '🏎️ Garagem e Arsenal', '🏎️ Garaj & Cephanelik'],

    // Common Filters & Badges
    'À faire uniquement': ['To-do only', 'Solo pendientes', 'Nur offen', 'Solo da fare', 'Apenas pendentes', 'Sadece yapılacaklar'],
    'Tout afficher': ['Show all', 'Mostrar todo', 'Alle anzeigen', 'Mostra tutto', 'Mostrar tudo', 'Hepsini göster'],
    'Terminés': ['Completed', 'Completados', 'Erledigt', 'Completati', 'Concluídos', 'Tamamlananlar'],
    'À faire': ['To-do', 'Pendiente', 'Offen', 'Da fare', 'A fazer', 'Yapılacak'],
    'Terminé': ['Done', 'Completado', 'Erledigt', 'Completato', 'Concluído', 'Tamamlandı'],
    'Terminé !': ['Done!', '¡Completado!', 'Erledigt!', 'Completato!', 'Concluído!', 'Tamamlandı!'],
    'En cours': ['In progress', 'En progreso', 'In Arbeit', 'In corso', 'Em andamento', 'Devam ediyor'],
    '✕ Fermer': ['✕ Close', '✕ Cerrar', '✕ Schließen', '✕ Chiudi', '✕ Fechar', '✕ Kapat'],
    'Envoyer': ['Send', 'Enviar', 'Senden', 'Invia', 'Enviar', 'Gönder'],
    'Comparer': ['Compare', 'Comparar', 'Vergleichen', 'Confronta', 'Comparar', 'Karşılaştır'],
    'Actualiser': ['Refresh', 'Actualizar', 'Aktualisieren', 'Aggiorna', 'Atualizar', 'Yenile'],

    // 35 Official Checklist Categories & Sections
    'Histoire & Tâches': ['Story & Tasks', 'Historia y Tareas', 'Story & Aufgaben', 'Storia e Incarichi', 'História e Tarefas', 'Hikâye ve Görevler'],
    'Exploration & Activités': ['Exploration & Activities', 'Exploración y Actividades', 'Erkundung & Aktivitäten', 'Esplorazione e Attività', 'Exploração e Atividades', 'Keşif ve Aktiviteler'],
    'Découvertes & Compendium': ['Discovery & Compendium', 'Descubrimientos y Compendio', 'Entdeckungen & Kompendium', 'Scoperte e Compendio', 'Descobertas e Compêndio', 'Keşifler ve Ansiklopedi'],
    'Histoire principale': ['Main Story', 'Historia principal', 'Hauptstory', 'Storia principale', 'História principal', 'Ana Hikâye'],
    'Tâches optionnelles terminées': ['Optional Tasks Completed', 'Tareas opcionales completadas', 'Optionale Aufgaben erledigt', 'Incarichi opzionali completati', 'Tarefas opcionais concluídas', 'Tamamlanan isteğe bağlı görevler'],
    'Opérations de gangs nettoyées': ['Gang Operations Cleared', 'Operaciones de bandas despejadas', 'Gang-Operationen bereinigt', 'Operazioni delle gang ripulite', 'Operações de gangues limpas', 'Temizlenen çete operasyonları'],
    'Braquages de banques terminés': ['Bank Jobs Completed', 'Atracos a bancos completados', 'Banküberfälle abgeschlossen', 'Rapine in banca completate', 'Assaltos a bancos concluídos', 'Tamamlanan banka soygunları'],
    'Braquages de prêts sur salaire terminés': ['Payday Loan Heists Completed', 'Atracos a casas de préstamos', 'Zahltagskredit-Überfälle', 'Rapine prestiti completate', 'Assaltos a financeiras', 'Tamamlanan kredi bürosu soygunları'],
    "Casses express (Smash 'n' Grabs)": ["Smash 'n' Grabs", "Robos exprés (Smash 'n' Grabs)", "Blitzeinbrüche (Smash 'n' Grabs)", "Furti lampo (Smash 'n' Grabs)", "Assaltos relâmpago (Smash 'n' Grabs)", "Hızlı soygunlar (Smash 'n' Grabs)"],
    'Braquages de commerces (Stick Ups)': ['Store Stick Ups', 'Atracos a tiendas (Stick Ups)', 'Ladenüberfälle (Stick Ups)', 'Rapine ai negozi (Stick Ups)', 'Assaltos a lojas (Stick Ups)', 'Dükkan soygunları (Stick Ups)'],
    'Recel de stupéfiants': ['Narcotics Fenced', 'Venta de narcóticos', 'Drogenhehlerei', 'Ricettazione narcotici', 'Receptação de narcóticos', 'Uyuşturucu kaçakçılığı'],
    'Recel de bijoux': ['Jewelry Fenced', 'Venta de joyas', 'Schmuckhehlerei', 'Ricettazione gioielli', 'Receptação de joias', 'Mücevher kaçakçılığı'],
    'Blanchiment de billets marqués': ['Marked Bills Laundered', 'Blanqueo de billetes marcados', 'Geldwäsche markierter Scheine', 'Riciclaggio banconote segnate', 'Lavagem de notas marcadas', 'İşaretli banknot aklama'],
    'Coffres-forts braqués': ['Vaults Robbed', 'Cajas fuertes robadas', 'Tresore geknackt', 'Casseforti svaligiate', 'Cofres assaltados', 'Soyulan kasalar'],
    'Recel de véhicules': ['Vehicles Fenced', 'Venta de vehículos robados', 'Fahrzeughehlerei', 'Ricettazione veicoli', 'Receptação de veículos', 'Çalıntı araç satışı'],
    'Collections Kenton complétées': ['Kenton Collections Completed', 'Colecciones Kenton completadas', 'Kenton-Sammlungen komplett', 'Collezioni Kenton completate', 'Coleções Kenton concluídas', 'Tamamlanan Kenton koleksiyonları'],
    'Sets de cartes à collectionner trouvés': ['Trading Card Sets Found', 'Sets de cartas coleccionables', 'Sammelkarten-Sets gefunden', 'Set di carte collezionabili', 'Conjuntos de cartas encontrados', 'Bulunan koleksiyon kartı setleri'],
    'Lieux WAiNK scannés': ['WAiNK Locations Scanned', 'Lugares WAiNK escaneados', 'WAiNK-Orte gescannt', 'Luoghi WAiNK scansionati', 'Locais WAiNK escaneados', 'Taranan WAiNK noktaları'],
    'Découvertes sous-marines': ['Underwater Discoveries', 'Descubrimientos submarinos', 'Unterwasser-Entdeckungen', 'Scoperte subacquee', 'Descobertas subaquáticas', 'Su altı keşifleri'],
    'Magazines, livres & comics trouvés': ['Magazines, Books & Comics Found', 'Revistas, libros y cómics', 'Magazine, Bücher & Comics', 'Riviste, libri e fumetti', 'Revistas, livros e quadrinhos', 'Bulunan dergi, kitap ve çizgi romanlar'],
    'Spots de méditation terminés': ['Meditation Spots Completed', 'Puntos de meditación', 'Meditationsorte abgeschlossen', 'Punti di meditazione', 'Pontos de meditação', 'Tamamlanan meditasyon noktaları'],
    'Styles découverts': ['Styles Discovered', 'Estilos descubiertos', 'Stile entdeckt', 'Stili scoperti', 'Estilos descobertos', 'Keşfedilen stiller'],
    'Courses uniques remportées': ['Unique Races Won', 'Carreras únicas ganadas', 'Einzigartige Rennen gewonnen', 'Gare uniche vinte', 'Corridas únicas vencidas', 'Kazanılan benzersiz yarışlar'],
    'Médailles d’or — Défis de course': ['Gold Medals — Race Challenges', 'Medallas de oro — Carreras', 'Goldmedaillen — Renn-Challenges', 'Medaglie d’oro — Sfide corsa', 'Medalhas de ouro — Corridas', 'Altın Madalyalar — Yarış Mücadeleleri'],
    'Médailles d’or — Stands de tir': ['Gold Medals — Shooting Ranges', 'Medallas de oro — Tiro', 'Goldmedaillen — Schießstände', 'Medaglie d’oro — Poligoni', 'Medalhas de ouro — Estandes de tiro', 'Altın Madalyalar — Atış Poligonları'],
    'Jeux d’arcade joués': ['Arcade Games Played', 'Juegos arcade jugados', 'Arcade-Spiele gespielt', 'Giochi arcade giocati', 'Jogos arcade jogados', 'Oynanan arcade oyunları'],
    'Adversaires de billard battus': ['Pool Opponents Beaten', 'Rivales de billar vencidos', 'Billard-Gegner besiegt', 'Avversari di biliardo battuti', 'Oponentes de sinuca vencidos', 'Yenilen bilardo rakipleri'],
    'Parcours de mini-golf joués': ['Mini-Golf Courses Played', 'Campos de minigolf jugados', 'Minigolf-Kurse gespielt', 'Campi da minigolf giocati', 'Campos de minigolfe jogados', 'Oynanan mini golf sahaları'],
    'Paniers de basket réussis': ['Basketball Hoops Scored', 'Canastas de baloncesto', 'Basketballkörbe erzielt', 'Canestri da basket segnati', 'Cestas de basquete feitas', 'Atılan basketbol sayıları'],
    'Contre-la-montre de drones terminés': ['Drone Time Trials Completed', 'Contrarreloj de drones', 'Drohnen-Zeitrennen erledigt', 'Prove a tempo droni', 'Contrarrelógios de drones', 'Tamamlanan drone zamana karşı yarışları'],
    'Cascades uniques réussies': ['Unique Stunts Completed', 'Acrobacias únicas logradas', 'Einzigartige Stunts geschafft', 'Acrobazie uniche riuscite', 'Acrobacias únicas concluídas', 'Başarılan benzersiz akrobasiler'],
    'Défis terminés (70 requis sur 80)': ['Challenges Completed (70/80 required)', 'Desafíos completados (70 de 80)', 'Challenges erledigt (70 von 80)', 'Sfide completate (70 su 80)', 'Desafios concluídos (70 de 80)', 'Tamamlanan mücadeleler (70/80 gerekli)'],
    'Cibles de Bret (Target Decks)': ["Bret's Target Decks", 'Objetivos de Bret (Target Decks)', 'Brets Zielkarten (Target Decks)', 'Bersagli di Bret (Target Decks)', 'Alvos de Bret (Target Decks)', "Bret'in Hedef Desteleri"],
    'Véhicules de base découverts': ['Base Vehicles Discovered', 'Vehículos base descubiertos', 'Basisfahrzeuge entdeckt', 'Veicoli base scoperti', 'Veículos base descobertos', 'Keşfedilen temel araçlar'],
    'Armes standards découvertes': ['Standard Weapons Discovered', 'Armas estándar descubiertas', 'Standardwaffen entdeckt', 'Armi standard scoperte', 'Armas padrão descobertas', 'Keşfedilen standart silahlar'],
    'Animaux découverts': ['Animals Discovered', 'Animales descubiertos', 'Tiere entdeckt', 'Animali scoperti', 'Animais descobertos', 'Keşfedilen hayvanlar'],

    // Welcome Onboarding (0-save screen)
    '🌴 Bienvenue sur LeonidaTracker !': ['🌴 Welcome to LeonidaTracker!', '🌴 ¡Bienvenido a LeonidaTracker!', '🌴 Willkommen bei LeonidaTracker!', '🌴 Benvenuto su LeonidaTracker!', '🌴 Bem-vindo ao LeonidaTracker!', '🌴 LeonidaTracker’a Hoş Geldin!'],
    '🗺️ Explorer la Carte sans save': ['🗺️ Explore Map without save', '🗺️ Explorar Mapa sin partida', '🗺️ Karte ohne Save erkunden', '🗺️ Esplora Mappa senza save', '🗺️ Explorar Mapa sem save', '🗺️ Kayıtsız Haritayı Keşfet'],
    '📥 Importer une save (memory.dat)': ['📥 Import save (memory.dat)', '📥 Importar partida (memory.dat)', '📥 Spielstand importieren', '📥 Importa save (memory.dat)', '📥 Importar save (memory.dat)', '📥 Kayıt içe aktar (memory.dat)'],
    '1️⃣ Pare-feu Windows': ['1️⃣ Windows Firewall', '1️⃣ Cortafuegos Windows', '1️⃣ Windows-Firewall', '1️⃣ Firewall Windows', '1️⃣ Firewall do Windows', '1️⃣ Windows Güvenlik Duvarı'],
    '2️⃣ Compte GarlicSaves': ['2️⃣ GarlicSaves Account', '2️⃣ Cuenta GarlicSaves', '2️⃣ GarlicSaves-Konto', '2️⃣ Account GarlicSaves', '2️⃣ Conta GarlicSaves', '2️⃣ GarlicSaves Hesabı'],
    '3️⃣ Appairer la PS5': ['3️⃣ Pair your PS5', '3️⃣ Emparejar PS5', '3️⃣ PS5 koppeln', '3️⃣ Abbina la PS5', '3️⃣ Parear o PS5', '3️⃣ PS5 Eşleştir'],
    '4️⃣ Bouton Power (1 s)': ['4️⃣ Power Button (1s)', '4️⃣ Botón Power (1 s)', '4️⃣ Power-Taste (1 Sek.)', '4️⃣ Tasto Power (1 s)', '4️⃣ Botão Power (1 s)', '4️⃣ Güç Düğmesi (1 sn)'],
    '📡 Retour Synchro PS5': ['📡 Back to PS5 Sync', '📡 Volver a Sincro PS5', '📡 Zurück zu PS5-Sync', '📡 Torna a Sincro PS5', '📡 Voltar à Sinc. PS5', '📡 PS5 Eşitlemeye Dön'],
    '📥 Importer save': ['📥 Import save', '📥 Importar partida', '📥 Save importieren', '📥 Importa save', '📥 Importar save', '📥 Kayıt aktar'],

    // PS5 Sync Screen
    '🎮 PlayStation 5': ['🎮 PlayStation 5', '🎮 PlayStation 5', '🎮 PlayStation 5', '🎮 PlayStation 5', '🎮 PlayStation 5', '🎮 PlayStation 5'],
    '🔍 Détecter PS5': ['🔍 Detect PS5', '🔍 Detectar PS5', '🔍 PS5 suchen', '🔍 Rileva PS5', '🔍 Detectar PS5', '🔍 PS5 Bul'],
    '🔗 Appairer': ['🔗 Pair', '🔗 Emparejar', '🔗 Koppeln', '🔗 Abbina', '🔗 Parear', '🔗 Eşleştir'],
    '🔑 Se connecter': ['🔑 Sign in', '🔑 Iniciar sesión', '🔑 Anmelden', '🔑 Accedi', '🔑 Entrar', '🔑 Giriş yap'],
    '🛡️ Réseau & Pare-feu Windows': ['🛡️ Network & Windows Firewall', '🛡️ Red y Cortafuegos Windows', '🛡️ Netzwerk & Windows-Firewall', '🛡️ Rete e Firewall Windows', '🛡️ Rede e Firewall Windows', '🛡️ Ağ ve Windows Güvenlik Duvarı'],
    '↻ Rafraîchir': ['↻ Refresh', '↻ Actualizar', '↻ Aktualisieren', '↻ Aggiorna', '↻ Atualizar', '↻ Yenile'],
    '🛡️ Configurer pare-feu (Admin)': ['🛡️ Configure Firewall (Admin)', '🛡️ Configurar cortafuegos (Admin)', '🛡️ Firewall einrichten (Admin)', '🛡️ Configura firewall (Admin)', '🛡️ Configurar firewall (Admin)', '🛡️ Güvenlik Duvarını Ayarla (Yönetici)'],
    '📂 Dossier': ['📂 Folder', '📂 Carpeta', '📂 Ordner', '📂 Cartella', '📂 Pasta', '📂 Klasör'],
    '📡 Mettre à jour ma progression depuis la PS5': ['📡 Update my progress from PS5', '📡 Actualizar progreso desde PS5', '📡 Fortschritt von PS5 aktualisieren', '📡 Aggiorna progressi da PS5', '📡 Atualizar progresso do PS5', '📡 PS5’ten ilerlememi güncelle'],
    '⬇️ Récupérer ma dernière save PS5': ['⬇️ Fetch my latest PS5 save', '⬇️ Obtener última partida PS5', '⬇️ Neuesten PS5-Spielstand laden', '⬇️ Scarica ultimo save PS5', '⬇️ Baixar último save do PS5', '⬇️ Son PS5 kaydımı al'],
    '🔄 Réessayer le déchiffrement (sans PS5)': ['🔄 Retry decryption (without PS5)', '🔄 Reintentar descifrado (sin PS5)', '🔄 Entschlüsselung wiederholen (ohne PS5)', '🔄 Riprova decifratura (senza PS5)', '🔄 Tentar descriptografar (sem PS5)', '🔄 Şifre çözmeyi yeniden dene (PS5’siz)'],
    '⛔ Annuler': ['⛔ Cancel', '⛔ Cancelar', '⛔ Abbrechen', '⛔ Annulla', '⛔ Cancelar', '⛔ İptal'],
    '✅ Appairée': ['✅ Paired', '✅ Emparejada', '✅ Gekoppelt', '✅ Abbinata', '✅ Pareado', '✅ Eşleşti'],
    'Non appairée': ['Not paired', 'No emparejada', 'Nicht gekoppelt', 'Non abbinata', 'Não pareado', 'Eşleşmedi'],
    'Déconnectée': ['Disconnected', 'Desconectada', 'Getrennt', 'Disconnessa', 'Desconectado', 'Bağlı değil'],
    '✅ Connecté': ['✅ Connected', '✅ Conectado', '✅ Verbunden', '✅ Connesso', '✅ Conectado', '✅ Bağlı'],
    'Non connecté': ['Not connected', 'No conectado', 'Nicht verbunden', 'Non connesso', 'Não conectado', 'Bağlı değil'],
    'À vérifier': ['Check needed', 'Revisar', 'Prüfen', 'Da verificare', 'Verificar', 'Kontrol et'],

    // Settings Modal
    '⚙️ Options & Paramètres — LeonidaTracker': ['⚙️ Settings & Options — LeonidaTracker', '⚙️ Opciones y Ajustes — LeonidaTracker', '⚙️ Optionen & Einstellungen — LeonidaTracker', '⚙️ Opzioni e Impostazioni — LeonidaTracker', '⚙️ Opções e Configurações — LeonidaTracker', '⚙️ Ayarlar ve Seçenekler — LeonidaTracker'],
    'Tous les réglages sont enregistrés automatiquement en local sur ton PC.': [
      'All settings are saved automatically locally on your PC.',
      'Todos los ajustes se guardan automáticamente en tu PC.',
      'Alle Einstellungen werden automatisch lokal auf deinem PC gespeichert.',
      'Tutte le impostazioni vengono salvate localmente sul tuo PC.',
      'Todas as configurações são salvas localmente no seu PC.',
      'Tüm ayarlar bilgisayarında yerel olarak otomatik kaydedilir.',
    ],
    '🎨 Apparence': ['🎨 Appearance', '🎨 Apariencia', '🎨 Aussehen', '🎨 Aspetto', '🎨 Aparência', '🎨 Görünüm'],
    '🗺️ Carte': ['🗺️ Map', '🗺️ Mapa', '🗺️ Karte', '🗺️ Mappa', '🗺️ Mapa', '🗺️ Harita'],
    '🤖 Coach IA / Ollama': ['🤖 AI Coach / Ollama', '🤖 Coach IA / Ollama', '🤖 KI-Coach / Ollama', '🤖 Coach IA / Ollama', '🤖 Coach IA / Ollama', '🤖 YZ Koçu / Ollama'],
    '🏆 Progression & Outils': ['🏆 Progress & Tools', '🏆 Progreso y Herramientas', '🏆 Fortschritt & Tools', '🏆 Progressi e Strumenti', '🏆 Progresso e Ferramentas', '🏆 İlerleme ve Araçlar'],
    '📡 Système & Données': ['📡 System & Data', '📡 Sistema y Datos', '📡 System & Daten', '📡 Sistema e Dati', '📡 Sistema e Dados', '📡 Sistem ve Veriler'],
    '🌍 Langue de l\'application': ['🌍 Application Language', '🌍 Idioma de la aplicación', '🌍 App-Sprache', '🌍 Lingua dell\'applicazione', '🌍 Idioma do aplicativo', '🌍 Uygulama Dili'],
    '🎨 Thème visuel': ['🎨 Visual Theme', '🎨 Tema visual', '🎨 Farbschema', '🎨 Tema visivo', '🎨 Tema visual', '🎨 Görsel Tema'],
    '📐 Densité d\'affichage': ['📐 Display Density', '📐 Densidad de pantalla', '📐 Anzeigedichte', '📐 Densità visualizzazione', '📐 Densidade de exibição', '📐 Ekran Yoğunluğu'],
    '🏠 Onglet ouvert au démarrage': ['🏠 Default Startup Tab', '🏠 Pestaña de inicio', '🏠 Start-Tab', '🏠 Scheda iniziale', '🏠 Aba inicial', '🏠 Başlangıç Sekmesi'],
    '🧹 Filtre par défaut des listes': ['🧹 Default List Filter', '🧹 Filtro de listas', '🧹 Standard-Listenfilter', '🧹 Filtro predefinito', '🧹 Filtro padrão', '🧹 Varsayılan Liste Filtresi'],
    '🎥 Mode Streamer / Confidentialité': ['🎥 Streamer / Privacy Mode', '🎥 Modo Streamer / Privacidad', '🎥 Streamer- / Datenschutzmodus', '🎥 Modalità Streamer / Privacy', '🎥 Modo Streamer / Privacidade', '🎥 Yayıncı / Gizlilik Modu'],
    '⚡ Réduire les animations': ['⚡ Reduce Animations', '⚡ Reducir animaciones', '⚡ Animationen reduzieren', '⚡ Riduci animazioni', '⚡ Reduzir animações', '⚡ Animasyonları Azalt'],
    '🤖 Bouton flottant Coach IA en bas à droite': ['🤖 Floating AI Coach Button', '🤖 Botón flotante Coach IA', '🤖 Schwebender KI-Coach-Button', '🤖 Pulsante flottante Coach IA', '🤖 Botão flutuante Coach IA', '🤖 Yüzen YZ Koçu Düğmesi'],
    '🌙 Style de la carte par défaut': ['🌙 Default Map Style', '🌙 Estilo de mapa', '🌙 Standard-Kartenstil', '🌙 Stile mappa', '🌙 Estilo do mapa', '🌙 Varsayılan Harita Stili'],
    '✅ Masquer les points déjà validés': ['✅ Hide completed pins', '✅ Ocultar puntos completados', '✅ Erledigte Pins ausblenden', '✅ Nascondi punti completati', '✅ Ocultar pontos concluídos', '✅ Tamamlanan noktaları gizle'],
    '🏷️ Afficher les noms de quartiers & lieux': ['🏷️ Show area & place names', '🏷️ Mostrar nombres de zonas', '🏷️ Ortsnamen anzeigen', '🏷️ Mostra nomi luoghi', '🏷️ Mostrar nomes de locais', '🏷️ Bölge ve yer adlarını göster'],
    '📍 Taille des marqueurs (pins)': ['📍 Marker (Pin) Size', '📍 Tamaño de marcadores', '📍 Pin-Größe', '📍 Dimensione marcatori', '📍 Tamanho dos marcadores', '📍 İşaretçi Boyutu'],
    '🧭 Nombre d\'étapes de l\'itinéraire optimisé (touche R)': ['🧭 Optimized Route Stops (R key)', '🧭 Paradas de ruta óptima (tecla R)', '🧭 Routen-Stopps (Taste R)', '🧭 Tappe percorso ottimizzato (R)', '🧭 Paradas da rota otimizada (R)', '🧭 Optimize Rota Durakları (R tuşu)'],
    '🎯 Centrer automatiquement sur le joueur': ['🎯 Auto-center on player', '🎯 Centrar en el jugador', '🎯 Auf Spieler zentrieren', '🎯 Centra sul giocatore', '🎯 Centralizar no jogador', '🎯 Oyuncuya otomatik odaklan'],
    '🧠 Moteur du Coach IA': ['🧠 AI Coach Engine', '🧠 Motor del Coach IA', '🧠 KI-Coach-Engine', '🧠 Motore Coach IA', '🧠 Motor do Coach IA', '🧠 YZ Koçu Motoru'],
    '📦 Modèle IA local préféré': ['📦 Preferred Local AI Model', '📦 Modelo IA local', '📦 Bevorzugtes lokales KI-Modell', '📦 Modello IA locale', '📦 Modelo IA local', '📦 Tercih Edilen Yerel YZ Modeli'],
    '🗣️ Style des réponses': ['🗣️ Response Style', '🗣️ Estilo de respuesta', '🗣️ Antwortstil', '🗣️ Stile risposte', '🗣️ Estilo das respostas', '🗣️ Yanıt Tarzı'],
    '🔍 Tester maintenant': ['🔍 Test now', '🔍 Probar ahora', '🔍 Jetzt testen', '🔍 Testa ora', '🔍 Testar agora', '🔍 Şimdi test et'],
    '📂 Ouvrir le dossier': ['📂 Open folder', '📂 Abrir carpeta', '📂 Ordner öffnen', '📂 Apri cartella', '📂 Abrir pasta', '📂 Klasörü aç'],
    '🛡️ Configurer (Admin)': ['🛡️ Configure (Admin)', '🛡️ Configurar (Admin)', '🛡️ Einrichten (Admin)', '🛡️ Configura (Admin)', '🛡️ Configurar (Admin)', '🛡️ Yapılandır (Yönetici)'],
    '⬇️ Exporter': ['⬇️ Export', '⬇️ Exportar', '⬇️ Exportieren', '⬇️ Esporta', '⬇️ Exportar', '⬇️ Dışa aktar'],
    '⬆️ Restaurer': ['⬆️ Restore', '⬆️ Restaurar', '⬆️ Wiederherstellen', '⬆️ Ripristina', '⬆️ Restaurar', '⬆️ Geri yükle'],
    '🧹 Vider le cache': ['🧹 Clear cache', '🧹 Limpiar caché', '🧹 Cache leeren', '🧹 Svuota cache', '🧹 Limpar cache', '🧹 Önbelleği temizle'],
    '♻️ Réinitialiser': ['♻️ Reset', '♻️ Restablecer', '♻️ Zurücksetzen', '♻️ Ripristina', '♻️ Redefinir', '♻️ Sıfırla'],
    '📥 Choisir un fichier': ['📥 Choose file', '📥 Elegir archivo', '📥 Datei wählen', '📥 Scegli file', '📥 Escolher arquivo', '📥 Dosya seç'],
    '⚖️ Ouvrir le comparateur': ['⚖️ Open Comparator', '⚖️ Abrir comparador', '⚖️ Vergleicher öffnen', '⚖️ Apri comparatore', '⚖️ Abrir comparador', '⚖️ Karşılaştırıcıyı aç'],
    '📸 Générer ma carte PNG': ['📸 Generate PNG Card', '📸 Generar tarjeta PNG', '📸 PNG-Karte erstellen', '📸 Genera scheda PNG', '📸 Gerar card PNG', '📸 PNG Kart Oluştur'],

    // Coach Drawer
    '100 % local • Branché en direct sur ta sauvegarde GTA VI': [
      '100% local • Live-connected to your GTA VI save',
      '100 % local • Conectado en directo a tu partida de GTA VI',
      '100% lokal • Direkt mit deinem GTA VI Save verbunden',
      '100% locale • Collegato al tuo salvataggio GTA VI',
      '100% local • Conectado ao seu save de GTA VI',
      '%100 yerel • GTA VI kaydına canlı bağlı',
    ],
    '🎯 Que faire maintenant ?': ['🎯 What to do next?', '🎯 ¿Qué hago ahora?', '🎯 Was als Nächstes?', '🎯 Cosa faccio ora?', '🎯 O que fazer agora?', '🎯 Şimdi ne yapmalıyım?'],
    '🏆 Trophées rapides': ['🏆 Quick Trophies', '🏆 Trofeos rápidos', '🏆 Schnelle Trophäen', '🏆 Trofei veloci', '🏆 Troféus rápidos', '🏆 Hızlı Kupalar'],
    '🔥 Défi le plus proche': ['🔥 Closest Challenge', '🔥 Desafío más cercano', '🔥 Nächste Challenge', '🔥 Sfida più vicina', '🔥 Desafio mais próximo', '🔥 En Yakın Mücadele'],
    '🗺️ Plus proche de moi': ['🗺️ Nearest to me', '🗺️ Más cercano a mí', '🗺️ In meiner Nähe', '🗺️ Più vicino a me', '🗺️ Mais perto de mim', '🗺️ Bana en yakın'],
    '💰 Argent & Braquages': ['💰 Cash & Heists', '💰 Dinero y Atracos', '💰 Geld & Überfälle', '💰 Soldi e Rapine', '💰 Dinheiro e Assaltos', '💰 Para & Soygunlar'],
    '📡 Aide PS5': ['📡 PS5 Help', '📡 Ayuda PS5', '📡 PS5-Hilfe', '📡 Aiuto PS5', '📡 Ajuda PS5', '📡 PS5 Yardım'],
    '⏳ Réflexion en cours…': ['⏳ Thinking…', '⏳ Pensando…', '⏳ Denke nach…', '⏳ Elaborazione…', '⏳ Pensando…', '⏳ Düşünüyor…'],

    // PNG Share & Comparator Modals
    '📸 Carte de progression partageable (0 donnée privée)': [
      '📸 Shareable Progress Card (0 private data)',
      '📸 Tarjeta de progreso compartible (0 datos privados)',
      '📸 Teilbare Fortschrittskarte (0 private Daten)',
      '📸 Scheda progressi condivisibile (0 dati privati)',
      '📸 Card de progresso compartilhável (0 dados privados)',
      '📸 Paylaşılabilir İlerleme Kartı (0 özel veri)',
    ],
    '📝 Copier texte Discord': ['📝 Copy Discord Text', '📝 Copiar texto Discord', '📝 Discord-Text kopieren', '📝 Copia testo Discord', '📝 Copiar texto Discord', '📝 Discord Metnini Kopyala'],
    "📋 Copier l'image": ['📋 Copy Image', '📋 Copiar imagen', '📋 Bild kopieren', '📋 Copia immagine', '📋 Copiar imagem', '📋 Görseli Kopyala'],
    '⬇️ Télécharger PNG': ['⬇️ Download PNG', '⬇️ Descargar PNG', '⬇️ PNG herunterladen', '⬇️ Scarica PNG', '⬇️ Baixar PNG', '⬇️ PNG İndir'],
    '⚖️ Comparateur de 2 sauvegardes': ['⚖️ 2-Save Comparator', '⚖️ Comparador de 2 partidas', '⚖️ 2-Spielstände-Vergleich', '⚖️ Confronto 2 salvataggi', '⚖️ Comparador de 2 saves', '⚖️ 2 Kayıt Karşılaştırıcı'],
    'Sauvegarde AVANT (ancienne)': ['Save BEFORE (older)', 'Partida ANTES (antigua)', 'Spielstand VORHER (älter)', 'Salvataggio PRIMA (vecchio)', 'Save ANTES (antigo)', 'ÖNCEKİ Kayıt (eski)'],
    'Sauvegarde APRÈS (récente)': ['Save AFTER (newer)', 'Partida DESPUÉS (reciente)', 'Spielstand NACHHER (neuer)', 'Salvataggio DOPO (recente)', 'Save DEPOIS (recente)', 'SONRAKİ Kayıt (yeni)'],

    // First-Launch Setup Wizard
    'Assistant de démarrage — LeonidaTracker': ['Setup Wizard — LeonidaTracker', 'Asistente inicial — LeonidaTracker', 'Einrichtungsassistent — LeonidaTracker', 'Configurazione guidata — LeonidaTracker', 'Assistente inicial — LeonidaTracker', 'Kurulum Sihirbazı — LeonidaTracker'],
    'Configuration guidée en 4 étapes simples': ['Guided setup in 4 easy steps', 'Configuración guiada en 4 pasos', 'Geführte Einrichtung in 4 Schritten', 'Configurazione guidata in 4 passi', 'Configuração guiada em 4 passos', '4 kolay adımda rehberli kurulum'],
    'Passer ✕': ['Skip ✕', 'Omitir ✕', 'Überspringen ✕', 'Salta ✕', 'Pular ✕', 'Atla ✕'],
    '← Précédent': ['← Back', '← Atrás', '← Zurück', '← Indietro', '← Voltar', '← Geri'],
    'Suivant →': ['Next →', 'Siguiente →', 'Weiter →', 'Avanti →', 'Avançar →', 'İleri →'],
    "✅ Terminer et ouvrir l'appli": ['✅ Finish & Open App', '✅ Finalizar y abrir app', '✅ Fertig & App öffnen', '✅ Fine e apri app', '✅ Concluir e abrir app', '✅ Bitir ve Uygulamayı Aç'],
    '🗺️ Explorer la Carte': ['🗺️ Explore Map', '🗺️ Explorar Mapa', '🗺️ Karte erkunden', '🗺️ Esplora Mappa', '🗺️ Explorar Mapa', '🗺️ Haritayı Keşfet'],
    '1. Langue': ['1. Language', '1. Idioma', '1. Sprache', '1. Lingua', '1. Idioma', '1. Dil'],
    '2. Pare-feu': ['2. Firewall', '2. Cortafuegos', '2. Firewall', '2. Firewall', '2. Firewall', '2. Güvenlik Duvarı'],
    '3. GarlicSaves': ['3. GarlicSaves', '3. GarlicSaves', '3. GarlicSaves', '3. GarlicSaves', '3. GarlicSaves', '3. GarlicSaves'],
    '4. PS5': ['4. PS5', '4. PS5', '4. PS5', '4. PS5', '4. PS5', '4. PS5'],
    '🛡️ Étape 2 — Réseau Privé & Pare-feu Windows': ['🛡️ Step 2 — Private Network & Windows Firewall', '🛡️ Paso 2 — Red Privada y Cortafuegos', '🛡️ Schritt 2 — Privates Netzwerk & Firewall', '🛡️ Passo 2 — Rete Privata e Firewall', '🛡️ Passo 2 — Rede Privada e Firewall', '🛡️ Adım 2 — Özel Ağ ve Windows Güvenlik Duvarı'],
    '🧄 Étape 3 — Connexion au serveur GarlicSaves': ['🧄 Step 3 — Connect to GarlicSaves Server', '🧄 Paso 3 — Conectar a GarlicSaves', '🧄 Schritt 3 — Mit GarlicSaves verbinden', '🧄 Passo 3 — Connessione a GarlicSaves', '🧄 Passo 3 — Conectar ao GarlicSaves', '🧄 Adım 3 — GarlicSaves Sunucusuna Bağlan'],
    '🎮 Étape 4 — Détecter & Appairer ta PS5': ['🎮 Step 4 — Detect & Pair your PS5', '🎮 Paso 4 — Detectar y Emparejar PS5', '🎮 Schritt 4 — PS5 erkennen & koppeln', '🎮 Passo 4 — Rileva e Abbina PS5', '🎮 Passo 4 — Detectar e Parear PS5', '🎮 Adım 4 — PS5’ini Bul ve Eşleştir'],
    '🛡️ Configurer le pare-feu (Admin)': ['🛡️ Configure Firewall (Admin)', '🛡️ Configurar cortafuegos (Admin)', '🛡️ Firewall einrichten (Admin)', '🛡️ Configura firewall (Admin)', '🛡️ Configurar firewall (Admin)', '🛡️ Güvenlik Duvarını Ayarla (Yönetici)'],
    '🔑 Se connecter à GarlicSaves': ['🔑 Sign in to GarlicSaves', '🔑 Iniciar sesión en GarlicSaves', '🔑 Bei GarlicSaves anmelden', '🔑 Accedi a GarlicSaves', '🔑 Entrar no GarlicSaves', '🔑 GarlicSaves’e Giriş Yap'],
    '🔍 Détecter ma PS5': ['🔍 Detect my PS5', '🔍 Detectar mi PS5', '🔍 Meine PS5 suchen', '🔍 Rileva la mia PS5', '🔍 Detectar meu PS5', '🔍 PS5’imi Bul'],
    "🔗 Lancer l'appairage": ['🔗 Start Pairing', '🔗 Iniciar emparejamiento', '🔗 Kopplung starten', '🔗 Avvia abbinamento', '🔗 Iniciar pareamento', '🔗 Eşleştirmeyi Başlat'],
    '↻ Revérifier': ['↻ Recheck', '↻ Comprobar', '↻ Neu prüfen', '↻ Ricontrolla', '↻ Verificar', '↻ Tekrar kontrol et'],
    '↻ Vérifier': ['↻ Check', '↻ Comprobar', '↻ Prüfen', '↻ Verifica', '↻ Verificar', '↻ Kontrol et'],
    '🪄 Assistant de 1er lancement': ['🪄 First-Launch Setup Wizard', '🪄 Asistente de inicio', '🪄 Einrichtungsassistent', '🪄 Configurazione guidata', '🪄 Assistente de início', '🪄 İlk Kurulum Sihirbazı'],
    "🪄 Lancer l'assistant": ['🪄 Launch Wizard', '🪄 Abrir asistente', '🪄 Assistent starten', '🪄 Avvia guida', '🪄 Abrir assistente', '🪄 Sihirbazı Başlat'],

    // Trophies HQ UI labels
    'Tous grades': ['All grades', 'Todos los grados', 'Alle Grade', 'Tutti i gradi', 'Todos os graus', 'Tüm dereceler'],
    'Toutes catégories': ['All categories', 'Todas las categorías', 'Alle Kategorien', 'Tutte le categorie', 'Todas as categorias', 'Tüm kategoriler'],
    'Caché': ['Hidden', 'Oculto', 'Versteckt', 'Nascosto', 'Oculto', 'Gizli'],
    '💡 Astuce Platine :': ['💡 Platinum Tip:', '💡 Consejo Platino:', '💡 Platin-Tipp:', '💡 Consiglio Platino:', '💡 Dica Platina:', '💡 Platin İpucu:'],
    '🎯 Ce qu’il manque :': ['🎯 What’s missing:', '🎯 Qué falta:', '🎯 Was fehlt:', '🎯 Cosa manca:', '🎯 O que falta:', '🎯 Eksik olan:'],
    '📍 Voir sur la carte': ['📍 View on Map', '📍 Ver en el mapa', '📍 Auf Karte zeigen', '📍 Vedi sulla mappa', '📍 Ver no mapa', '📍 Haritada gör'],
    '🔗 Ouvrir onglet': ['🔗 Open Tab', '🔗 Abrir pestaña', '🔗 Tab öffnen', '🔗 Apri scheda', '🔗 Abrir aba', '🔗 Sekmeyi aç'],
    '📍 Carte': ['📍 Map', '📍 Mapa', '📍 Karte', '📍 Mappa', '📍 Mapa', '📍 Harita'],
    '🔗 Onglet': ['🔗 Tab', '🔗 Pestaña', '🔗 Tab', '🔗 Scheda', '🔗 Aba', '🔗 Sekme'],
    '⚡ Tes prochains trophées les plus rapides à débloquer maintenant': [
      '⚡ Fastest Trophies You Can Unlock Next',
      '⚡ Trofeos más rápidos que puedes desbloquear ahora',
      '⚡ Schnellste nächste Trophäen',
      '⚡ Trofei più veloci da sbloccare ora',
      '⚡ Próximos troféus mais rápidos',
      '⚡ Şimdi Açabileceğin En Hızlı Kupalar',
    ],
    'Aucun trophée trouvé avec ces filtres.': ['No trophies found with these filters.', 'No se encontraron trofeos con estos filtros.', 'Keine Trophäen mit diesen Filtern gefunden.', 'Nessun trofeo trovato con questi filtri.', 'Nenhum troféu encontrado com estes filtros.', 'Bu filtrelerle kupa bulunamadı.'],
    '✅ Je l’ai déjà sur PS5': ['✅ I already have it on PS5', '✅ Ya lo tengo en PS5', '✅ Habe ich schon auf PS5', '✅ Ce l’ho già su PS5', '✅ Já tenho no PS5', '✅ PS5’te zaten açtım'],
    '↩️ Marquer non obtenu': ['↩️ Mark as not obtained', '↩️ Marcar como pendiente', '↩️ Als offen markieren', '↩️ Segna come mancante', '↩️ Marcar como pendente', '↩️ Alınmadı olarak işaretle'],
  };

  const LANG_IDX = { en: 0, es: 1, de: 2, it: 3, pt: 4, tr: 5 };
  const ORIG_TEXT = new WeakMap();
  const ORIG_PH = new WeakMap();
  let curLang = 'fr';
  let observer = null;
  let applying = false;

  function load() {
    try {
      const saved = localStorage.getItem(STORE_KEY);
      if (saved && LANGS.some(l => l.code === saved)) curLang = saved;
    } catch (_) {}
    document.documentElement.lang = curLang;
  }

  function getLang() { return curLang; }

  function translateText(raw) {
    if (!raw || curLang === 'fr') return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    const entry = MAP[trimmed];
    if (entry) {
      const idx = LANG_IDX[curLang];
      if (idx !== undefined && entry[idx]) {
        return raw.replace(trimmed, entry[idx]);
      }
    }
    return raw;
  }

  function t(frText) {
    return translateText(frText);
  }

  function walkAndTranslate(root) {
    if (!root || applying) return;
    applying = true;
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      let node;
      while ((node = walker.nextNode())) {
        const parentTag = node.parentElement?.tagName;
        if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'PRE' || parentTag === 'CODE') continue;
        if (!ORIG_TEXT.has(node)) {
          ORIG_TEXT.set(node, node.nodeValue);
        }
        const orig = ORIG_TEXT.get(node);
        const next = curLang === 'fr' ? orig : translateText(orig);
        if (node.nodeValue !== next) node.nodeValue = next;
      }

      if (root.querySelectorAll) {
        root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(el => {
          if (!ORIG_PH.has(el)) ORIG_PH.set(el, el.getAttribute('placeholder') || '');
          const orig = ORIG_PH.get(el);
          const next = curLang === 'fr' ? orig : translateText(orig);
          if (el.getAttribute('placeholder') !== next) el.setAttribute('placeholder', next);
        });
      }
    } finally {
      applying = false;
    }
  }

  function setLang(code) {
    if (!LANGS.some(l => l.code === code)) return;
    curLang = code;
    document.documentElement.lang = code;
    try { localStorage.setItem(STORE_KEY, code); } catch (_) {}
    const sel = document.getElementById('lang-select');
    if (sel && sel.value !== code) sel.value = code;
    walkAndTranslate(document.body);
    window.dispatchEvent(new CustomEvent('leonida:lang-changed', { detail: { lang: code } }));
  }

  function startObserver() {
    if (observer || !document.body) return;
    walkAndTranslate(document.body);
    observer = new MutationObserver((muts) => {
      if (applying || curLang === 'fr') return;
      for (const m of muts) {
        if (m.type === 'childList') {
          m.addedNodes.forEach(n => {
            if (n.nodeType === 1) walkAndTranslate(n);
            else if (n.nodeType === 3 && n.parentElement) walkAndTranslate(n.parentElement);
          });
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function trophyName(tr) {
    if (!tr) return '';
    if (typeof tr === 'string') return tr;
    const names = tr.names || {};
    return names[curLang] || (curLang === 'en' ? (tr.nameEn || tr.name) : (tr.nameFr || tr.name)) || tr.name || '';
  }

  function trophySubName(tr) {
    if (!tr || typeof tr === 'string') return '';
    const main = trophyName(tr);
    const en = tr.nameEn || tr.name || '';
    if (curLang !== 'en' && en && en.toLowerCase() !== main.toLowerCase()) return en;
    return '';
  }

  function trophyReq(tr) {
    if (!tr) return '';
    if (curLang === 'fr') return tr.reqFr || tr.reqEn || tr.req || '';
    return tr.reqEn || tr.reqFr || tr.req || '';
  }

  function trophyTip(tr) {
    if (!tr) return '';
    if (curLang === 'fr') return tr.tipFr || tr.tipEn || '';
    return tr.tipEn || tr.tipFr || '';
  }

  function trophyReason(qn) {
    if (!qn) return '';
    if (curLang === 'fr') return qn.reason || qn.reasonEn || '';
    return qn.reasonEn || qn.reason || '';
  }

  const TROPHY_CAT_MAP = {
    'Platine': { fr: 'Platine', en: 'Platinum', es: 'Platino', de: 'Platin', it: 'Platino', pt: 'Platina', tr: 'Platin' },
    'Histoire': { fr: 'Histoire', en: 'Story', es: 'Historia', de: 'Story', it: 'Storia', pt: 'História', tr: 'Hikâye' },
    '100 %': { fr: '100 %', en: '100%', es: '100 %', de: '100%', it: '100%', pt: '100%', tr: '%100' },
    'Exploration': { fr: 'Exploration', en: 'Exploration', es: 'Exploración', de: 'Erkundung', it: 'Esplorazione', pt: 'Exploração', tr: 'Keşif' },
    'Activités': { fr: 'Activités', en: 'Activities', es: 'Actividades', de: 'Aktivitäten', it: 'Attività', pt: 'Atividades', tr: 'Aktiviteler' },
    'Missions annexes': { fr: 'Missions annexes', en: 'Side Missions', es: 'Misiones secundarias', de: 'Nebenmissionen', it: 'Missioni secondarie', pt: 'Missões secundárias', tr: 'Yan Görevler' },
    'Défis': { fr: 'Défis', en: 'Challenges', es: 'Desafíos', de: 'Herausforderungen', it: 'Sfide', pt: 'Desafios', tr: 'Mücadeleler' },
    'Action': { fr: 'Action', en: 'Action', es: 'Acción', de: 'Action', it: 'Azione', pt: 'Ação', tr: 'Aksiyon' },
    'Crime': { fr: 'Crime', en: 'Crime', es: 'Crimen', de: 'Verbrechen', it: 'Crimine', pt: 'Crime', tr: 'Suç' },
    'Shopping': { fr: 'Shopping', en: 'Shopping', es: 'Compras', de: 'Shopping', it: 'Shopping', pt: 'Compras', tr: 'Alışveriş' },
    'Divers': { fr: 'Divers', en: 'Misc', es: 'Varios', de: 'Sonstiges', it: 'Varie', pt: 'Diversos', tr: 'Diğer' },
  };

  function trophyCat(cat, catNames) {
    if (!cat) return '';
    if (catNames && catNames[curLang]) return catNames[curLang];
    const row = TROPHY_CAT_MAP[cat];
    return (row && row[curLang]) || cat;
  }

  load();
  window.addEventListener('DOMContentLoaded', startObserver);

  return {
    LANGS, getLang, setLang, t,
    applyDOM: () => walkAndTranslate(document.body),
    trophyName, trophySubName, trophyReq, trophyTip, trophyReason, trophyCat,
  };
})();
