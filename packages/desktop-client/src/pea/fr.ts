import type { i18n as I18n } from 'i18next';

// French translations for the PEA strings. The official French bundle is
// downloaded at build time from the translations repository and has no
// entries for these fork-only keys, so they are overlaid on top of it.
export const peaFrenchTranslations: Record<string, string> = {
  'A payee is mapped to several securities.':
    'Un bénéficiaire est associé à plusieurs valeurs.',
  'A security has an invalid ISIN.': 'Une valeur a un ISIN invalide.',
  'A security has an invalid ticker.': 'Une valeur a un ticker invalide.',
  'A security is missing its payee.': "Il manque le bénéficiaire d'une valeur.",
  'A security is missing its ticker.': "Il manque le ticker d'une valeur.",
  'A ticker is mapped to several payees.':
    'Un ticker est associé à plusieurs bénéficiaires.',
  'Account holding the PEA operations. An off-budget account is recommended.':
    'Compte qui porte les opérations du PEA. Un compte hors budget est recommandé.',
  'Add a security': 'Ajouter une valeur',
  Allocation: 'Allocation',
  'Amount does not match quantity × price ± fees':
    'Le montant ne correspond pas à quantité × cours ± frais',
  'Amount sign does not match the operation':
    "Le signe du montant ne correspond pas à l'opération",
  'Average cost': 'PRU',
  'Base URL of your quotes proxy. Only tickers are sent to it. Leave empty to disable quote fetching.':
    'URL de base de votre proxy de cours. Seuls les tickers lui sont envoyés. Laisser vide pour désactiver la récupération des cours.',
  Buy: 'Achat',
  'Calculated cash = deposits - withdrawals - purchases + sales + dividends':
    'Liquidités calculées = versements - retraits - achats + ventes + dividendes',
  'Calculated cash = deposits {{deposits}} - withdrawals {{withdrawals}} - purchases {{purchases}} + sales {{sales}} + dividends {{dividends}}':
    'Liquidités calculées = versements {{deposits}} - retraits {{withdrawals}} - achats {{purchases}} + ventes {{sales}} + dividendes {{dividends}}',
  Cash: 'Liquidités',
  'Cash is calculated from the tagged operations (deposits, withdrawals, purchases, sales and dividends); it is not read from the bank account balance.':
    'Les liquidités sont calculées à partir des opérations taguées (versements, retraits, achats, ventes et dividendes) ; elles ne sont pas lues depuis le solde du compte bancaire.',
  'Cash {{cash}}': 'Liquidités {{cash}}',
  'Cash: {{cash}} · PEA value: {{value}}':
    'Liquidités : {{cash}} · Valeur du PEA : {{value}}',
  'Collected (sales + dividends)': 'Encaissé (ventes + dividendes)',
  Contribution: 'Contribution',
  'Cost of open positions': 'Coût des positions ouvertes',
  'Cost of sold shares': 'Coût des titres vendus',
  'currency {{currency}} is not EUR': "la devise {{currency}} n'est pas l'euro",
  'Current value': 'Valeur actuelle',
  Day: 'Séance',
  'Day contribution unavailable': 'Contribution du jour indisponible',
  'Day contribution {{amount}} ({{percent}})':
    'Contribution du jour {{amount}} ({{percent}})',
  Deposit: 'Versement',
  'Deposits minus withdrawals': 'Versements moins retraits',
  'Deposits {{deposits}} · Withdrawals {{withdrawals}}':
    'Versements {{deposits}} · Retraits {{withdrawals}}',
  Dividend: 'Dividende',
  Dividends: 'Dividendes',
  'Dividends received': 'Dividendes reçus',
  'Duplicated structured tag': 'Tag structuré en double',
  'Fees must not be negative': 'Les frais ne doivent pas être négatifs',
  'fees {{fees}}': 'frais {{fees}}',
  'Fix the errors above before saving.':
    "Corrigez les erreurs ci-dessus avant d'enregistrer.",
  'Fully sold': 'Soldée',
  'HTTP {{status}}': 'HTTP {{status}}',
  'Invalid number in a structured tag': 'Nombre invalide dans un tag structuré',
  'invalid response': 'réponse invalide',
  'Invested {{invested}} + collected {{collected}} + unrealized unavailable = value unavailable without quotes':
    'Placé {{invested}} + encaissé {{collected}} + latente indisponible = valeur indisponible sans cours',
  'Invested {{invested}} + collected {{collected}} + unrealized {{unrealized}} = value {{value}}':
    'Placé {{invested}} + encaissé {{collected}} + latente {{unrealized}} = valeur {{value}}',
  'ISIN (optional)': 'ISIN (optionnel)',
  'Limits and method': 'Limites et méthode',
  'Malformed transactions': 'Transactions mal formées',
  'Map each payee to its market ticker (and ISIN when known) so quotes can be fetched.':
    'Associez chaque bénéficiaire à son ticker de marché (et à son ISIN quand il est connu) pour récupérer les cours.',
  'Map payees to tickers in the settings to fetch quotes.':
    'Associez les bénéficiaires à des tickers dans les réglages pour récupérer les cours.',
  'Missing #cours: tag': 'Tag #cours: manquant',
  'Missing #qte: tag': 'Tag #qte: manquant',
  'Missing operation tag': "Tag d'opération manquant",
  'Missing payee': 'Bénéficiaire manquant',
  'Monthly reconstruction: each month is valued with the monthly closes of the securities held that month, plus the real cash balance at month end. A month holding a security without a monthly close has no value and is left blank, never carried over or estimated. The invested line is deposits minus withdrawals. The current month uses the latest quotes when they are complete.':
    'Reconstruction mensuelle : chaque mois est valorisé avec les clôtures mensuelles des valeurs détenues ce mois-là, plus le solde réel des liquidités en fin de mois. Un mois détenant une valeur sans clôture mensuelle est sans valeur et reste vide, jamais reporté ni estimé. La ligne du placé correspond aux versements moins les retraits. Le mois en cours utilise les derniers cours quand ils sont complets.',
  'Months holding {{names}} have no value: map those payees to tickers in the settings to complete the chart.':
    'Les mois détenant {{names}} sont sans valeur : associez ces bénéficiaires à des tickers dans les réglages pour compléter le graphique.',
  'network error': 'erreur réseau',
  'No dividend yet.': 'Aucun dividende pour le moment.',
  'No movement yet.': 'Aucun mouvement pour le moment.',
  'No open position.': 'Aucune position ouverte.',
  'No PEA account is configured yet. Choose the PEA account and map its payees to tickers in the settings to see the summary here.':
    "Aucun compte PEA n'est encore configuré. Choisissez le compte PEA et associez ses bénéficiaires à des tickers dans les réglages pour voir la synthèse ici.",
  'no price in response': 'aucun cours dans la réponse',
  'No realized result yet.': 'Aucun résultat encaissé pour le moment.',
  'Not configured': 'Non configuré',
  'Not enough history to draw the chart yet.':
    "Pas encore assez d'historique pour tracer le graphique.",
  'Open positions': 'Positions ouvertes',
  Overview: 'Vision globale',
  Payee: 'Bénéficiaire',
  'PEA account': 'Compte PEA',
  'PEA configuration problems': 'Problèmes de configuration du PEA',
  'PEA tracking': 'Suivi du PEA',
  'Price must be positive': 'Le cours doit être positif',
  Quantity: 'Quantité',
  'Quantity must be positive': 'La quantité doit être positive',
  'Quantity sold': 'Quantité vendue',
  Quote: 'Cours',
  'Quote unavailable': 'Cours indisponible',
  'Quote unavailable (no ticker mapped)':
    'Cours indisponible (aucun ticker associé)',
  'Quote unavailable ({{ticker}}: {{reason}})':
    'Cours indisponible ({{ticker}} : {{reason}})',
  'Quote {{quote}} ({{source}}) · {{time}}':
    'Cours {{quote}} ({{source}}) · {{time}}',
  'Quotes come from Yahoo Finance through the configured quotes proxy and may be delayed; a position without a quote is never valued at its average cost.':
    "Les cours viennent de Yahoo Finance via le proxy de cours configuré et peuvent être différés ; une position sans cours n'est jamais valorisée à son PRU.",
  'Quotes could not be fetched ({{tickers}}). The summary is shown without valuation.':
    "Les cours n'ont pas pu être récupérés ({{tickers}}). La synthèse est affichée sans valorisation.",
  'Quotes could not be fetched for {{tickers}}.':
    "Les cours n'ont pas pu être récupérés pour {{tickers}}.",
  'Quotes proxy URL': 'URL du proxy de cours',
  'Quotes: Yahoo Finance via the quotes proxy, possibly delayed · {{time}}':
    'Cours : Yahoo Finance via le proxy de cours, possiblement différés · {{time}}',
  'Realized result': 'Résultat réalisé',
  'Realized results by security': 'Ventes réalisées par valeur',
  'Recent movements': 'Derniers mouvements',
  'Recording operations': 'Saisie des opérations',
  Refresh: 'Actualiser',
  'Refresh quotes': 'Actualiser les cours',
  Remove: 'Supprimer',
  'Result breakdown': 'Décomposition du résultat',
  'Sale larger than the quantity held':
    'Vente supérieure à la quantité détenue',
  'Sale proceeds': 'Produit des ventes',
  'Sales are valued at the average cost (PRU) at the time of sale, purchase and sale fees included. The total result adds the dividends received for the security. Rows are sorted by total result, worst first.':
    "Les ventes sont valorisées au PRU au moment de la vente, frais d'achat et de vente inclus. Le résultat total ajoute les dividendes reçus pour la valeur. Les lignes sont triées par résultat total croissant.",
  'Sales {{sales}} · Dividends {{dividends}}':
    'Ventes {{sales}} · Dividendes {{dividends}}',
  Save: 'Enregistrer',
  'Save PEA settings': 'Enregistrer les réglages du PEA',
  Securities: 'Titres',
  'Securities {{securities}} · Cash {{cash}}':
    'Titres {{securities}} · Liquidités {{cash}}',
  Security: 'Valeur',
  'Select a payee': 'Choisir un bénéficiaire',
  Sell: 'Vente',
  'Set the quotes proxy URL in the settings to fetch quotes.':
    "Renseignez l'URL du proxy de cours dans les réglages pour récupérer les cours.",
  'Several operation tags': "Plusieurs tags d'opération",
  'Start from an empty list': "Repartir d'une liste vide",
  Status: 'Statut',
  'Still held': 'Encore détenue',
  'Structured tag not allowed for this operation':
    'Tag structuré non autorisé pour cette opération',
  'Tag each transaction of the PEA account with its operation: #versement and #retrait for external cash movements, #dividende for dividends, and #achat / #vente with quantity, price and fees, for example "#achat #qte:10 #cours:100.00 #frais:1.99". Buys and withdrawals are negative amounts; sales, dividends and deposits are positive.':
    'Taguez chaque transaction du compte PEA avec son opération : #versement et #retrait pour les mouvements de liquidités externes, #dividende pour les dividendes, et #achat / #vente avec quantité, cours et frais, par exemple "#achat #qte:10 #cours:100.00 #frais:1.99". Les achats et les retraits sont des montants négatifs ; les ventes, les dividendes et les versements sont positifs.',
  'The configured account no longer exists. Select another account or clear the configuration.':
    "Le compte configuré n'existe plus. Choisissez un autre compte ou effacez la configuration.",
  'The configured PEA account ({{name}}) is closed.':
    'Le compte PEA configuré ({{name}}) est fermé.',
  'The configured PEA account no longer exists. Choose another account in the settings.':
    "Le compte PEA configuré n'existe plus. Choisissez un autre compte dans les réglages.",
  'The PEA summary could not be loaded.':
    "La synthèse du PEA n'a pas pu être chargée.",
  'The quotes proxy URL is invalid.': "L'URL du proxy de cours est invalide.",
  'The securities mapping has an unexpected shape.':
    'La correspondance des valeurs a une forme inattendue.',
  'The securities mapping is not valid JSON.':
    "La correspondance des valeurs n'est pas du JSON valide.",
  'The securities mapping version is not supported.':
    "La version de la correspondance des valeurs n'est pas prise en charge.",
  'The stored securities mapping is invalid and could not be loaded:':
    "La correspondance des valeurs enregistrée est invalide et n'a pas pu être chargée :",
  'This account is closed: the PEA card will report it as missing until an open account is selected.':
    "Ce compte est fermé : la carte PEA le signalera comme absent jusqu'à ce qu'un compte ouvert soit choisi.",
  'This account is on-budget: PEA operations will affect your budget. An off-budget account is recommended, but tracking still works.':
    'Ce compte est dans le budget : les opérations du PEA affecteront votre budget. Un compte hors budget est recommandé, mais le suivi fonctionne quand même.',
  'This card is a tracking tool, not investment advice.':
    'Cette carte est un outil de suivi, pas un conseil en investissement.',
  Ticker: 'Ticker',
  'Ticker, e.g. AAA.PA': 'Ticker, par ex. AAA.PA',
  timeout: 'délai dépassé',
  Total: 'Total',
  'Total (securities + cash)': 'Total (titres + liquidités)',
  'Total dividends received (all time)':
    'Total des dividendes reçus (depuis le début)',
  'Total invested': 'Montant total placé',
  'Total result': 'Résultat total',
  'Total valuation (securities + cash)':
    'Valorisation totale (titres + liquidités)',
  'Track a French PEA from a dedicated account: the payee represents the security and tags describe each operation.':
    'Suivez un PEA français depuis un compte dédié : le bénéficiaire représente la valeur et les tags décrivent chaque opération.',
  Unavailable: 'Indisponible',
  'Unavailable without quotes': 'Indisponible sans cours',
  'Unknown payee': 'Bénéficiaire inconnu',
  'Unrealized gain/loss': 'Plus-value latente',
  Value: 'Valeur',
  'Value reconstruction': 'Reconstruction de la valeur',
  'Value vs invested': 'Valeur du PEA vs montant placé',
  Weight: 'Poids',
  Withdrawal: 'Retrait',
  'Yahoo error': 'erreur Yahoo',
  'Yahoo error {{code}}': 'erreur Yahoo {{code}}',
  '{{count}} transaction(s) are excluded from the calculations until their tags are fixed:':
    "{{count}} transaction(s) sont exclues des calculs jusqu'à correction de leurs tags :",
  '{{label}} × {{count}}': '{{label}} × {{count}}',
  '{{name}} (closed)': '{{name}} (fermé)',
  '{{percent}} of the remaining cost {{cost}}':
    '{{percent}} du coût restant {{cost}}',
  '{{points}} pts': '{{points}} pts',
  '{{quantity}} × {{price}}': '{{quantity}} × {{price}}',
};

export function registerPeaFrenchTranslations(i18n: I18n) {
  // Only once the backend has loaded the official fr bundle: registering
  // earlier (e.g. on the initial en load) makes i18next treat fr as
  // already loaded and skip that bundle.
  i18n.on('loaded', loaded => {
    if (loaded.fr?.translation) {
      i18n.addResourceBundle(
        'fr',
        'translation',
        peaFrenchTranslations,
        true,
        true,
      );
    }
  });
}
