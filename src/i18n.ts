// Hople's own sentences; everything shared is in the kit. Keys are English.
import type { Translations } from '@joewdavies/minigame-kit';

type Row = [en: string, es: string, fr: string, de: string];

const rows: Row[] = [
  [
    'Hople is a free daily geography game. Hop from city to city to get from the start to the destination.',
    'Hople es un juego de geografía diario y gratuito. Salta de ciudad en ciudad para ir desde la salida hasta el destino.',
    'Hople est un jeu de géographie quotidien et gratuit. Sautez de ville en ville pour aller du départ à la destination.',
    'Hople ist ein kostenloses tägliches Geografiespiel. Hüpfe von Stadt zu Stadt, um vom Start zum Ziel zu kommen.',
  ],
  [
    'Name any city or town inside the circle to hop there, and the circle moves with you. When the destination is inside the circle, you win. There is no limit on guesses, but fewer is better.',
    'Nombra cualquier ciudad o pueblo dentro del círculo para saltar allí, y el círculo se mueve contigo. Cuando el destino está dentro del círculo, ganas. No hay límite de intentos, pero cuantos menos, mejor.',
    'Nommez n’importe quelle ville dans le cercle pour y sauter, et le cercle vous suit. Quand la destination est dans le cercle, vous gagnez. Le nombre d’essais est illimité, mais moins il y en a, mieux c’est.',
    'Nenne eine beliebige Stadt im Kreis, um dorthin zu springen, und der Kreis wandert mit. Liegt das Ziel im Kreis, gewinnst du. Die Zahl der Versuche ist unbegrenzt, aber je weniger, desto besser.',
  ],
  [
    'The map is always centred on the city you are in. That keeps the circle truly round, and a straight line from you to the destination is the shortest way. Faraway places can look stretched, but they take their usual shape as you get closer.',
    'El mapa siempre está centrado en la ciudad donde estás. Así el círculo es realmente redondo, y una línea recta desde ti hasta el destino es el camino más corto. Los lugares lejanos pueden verse deformados, pero recuperan su forma habitual a medida que te acercas.',
    'La carte est toujours centrée sur la ville où vous êtes. Le cercle reste ainsi parfaitement rond, et une ligne droite de vous à la destination est le chemin le plus court. Les lieux lointains peuvent paraître étirés, mais ils reprennent leur forme habituelle à mesure que vous approchez.',
    'Die Karte ist immer auf die Stadt zentriert, in der du gerade bist. So bleibt der Kreis wirklich rund, und eine gerade Linie von dir zum Ziel ist der kürzeste Weg. Weit entfernte Orte können verzerrt aussehen, nehmen aber ihre gewohnte Form an, wenn du näher kommst.',
  ],
  [
    'Everyone gets the same route, and a new one arrives at midnight.',
    'Todos reciben la misma ruta, y a medianoche llega una nueva.',
    'Tout le monde reçoit le même itinéraire, et un nouveau arrive à minuit.',
    'Alle bekommen dieselbe Route, und um Mitternacht kommt eine neue.',
  ],
  [
    'A daily city-hopping game',
    'Un juego diario de saltar de ciudad en ciudad',
    'Un jeu quotidien de ville en ville',
    'Ein tägliches Städtehüpfspiel',
  ],
  [
    'Get from {from} to {to}.',
    'Ve de {from} a {to}.',
    'Allez de {from} à {to}.',
    'Reise von {from} nach {to}.',
  ],
  [
    'Get from {from} to {to}. Name any city inside the circle, big or small.',
    'Ve de {from} a {to}. Nombra cualquier ciudad dentro del círculo, grande o pequeña.',
    'Allez de {from} à {to}. Nommez n’importe quelle ville dans le cercle, grande ou petite.',
    'Reise von {from} nach {to}. Nenne eine beliebige Stadt im Kreis, ob groß oder klein.',
  ],
  [
    'Hop from city to city to reach the destination, in as few cities as you can. Try it:',
    'Salta de ciudad en ciudad hasta el destino, con las menos ciudades posibles. Pruébalo:',
    'Sautez de ville en ville jusqu’à la destination, en passant par le moins de villes possible. Essayez :',
    'Hüpfe von Stadt zu Stadt bis ans Ziel, mit so wenigen Städten wie möglich. Probier es aus:',
  ],
  [
    'Tap a city inside the circle.',
    'Toca una ciudad dentro del círculo.',
    'Touchez une ville dans le cercle.',
    'Tippe auf eine Stadt im Kreis.',
  ],
  [
    'The circle moves with you. Keep going!',
    'El círculo se mueve contigo. ¡Sigue!',
    'Le cercle vous suit. Continuez !',
    'Der Kreis wandert mit. Weiter so!',
  ],
  [
    'Too far! You stay put, but it counts as a guess.',
    '¡Demasiado lejos! No te mueves, pero cuenta como intento.',
    'Trop loin ! Vous restez sur place, mais cela compte comme un essai.',
    'Zu weit! Du bleibst stehen, aber es zählt als Versuch.',
  ],
  [
    '{city} is inside the circle, so you hop there and win!',
    '{city} está dentro del círculo: ¡saltas allí y ganas!',
    '{city} est dans le cercle : vous y sautez et gagnez !',
    '{city} liegt im Kreis: Du springst hin und gewinnst!',
  ],
  [
    'In the game you type the names. Any city or town works, not just capitals, and a name we don’t know costs nothing.',
    'En el juego escribes los nombres. Vale cualquier ciudad o pueblo, no solo las capitales, y un nombre que no conozcamos no cuenta.',
    'Dans le jeu, vous saisissez les noms. Toutes les villes comptent, pas seulement les capitales, et un nom inconnu ne coûte rien.',
    'Im Spiel gibst du die Namen ein. Jede Stadt zählt, nicht nur Hauptstädte, und ein unbekannter Name kostet nichts.',
  ],
  ['City data:', 'Datos de ciudades:', 'Données des villes :', 'Städtedaten:'],
  [
    'This site uses GoatCounter, a privacy-friendly analytics tool. It does not use cookies or collect personal data. It only collects anonymised usage statistics to understand overall traffic patterns. Your results stay in this browser.',
    'Este sitio usa GoatCounter, una herramienta de análisis respetuosa con la privacidad. No usa cookies ni recopila datos personales. Solo recopila estadísticas de uso anonimizadas para entender los patrones generales de tráfico. Tus resultados se quedan en este navegador.',
    'Ce site utilise GoatCounter, un outil d’analyse respectueux de la vie privée. Il n’utilise pas de cookies et ne collecte aucune donnée personnelle, uniquement des statistiques anonymisées sur la fréquentation. Vos résultats restent dans ce navigateur.',
    'Diese Website verwendet GoatCounter, ein datenschutzfreundliches Analysetool. Es nutzt keine Cookies und erhebt keine personenbezogenen Daten, sondern nur anonyme Nutzungsstatistiken zur Erkennung allgemeiner Besuchsmuster. Deine Ergebnisse bleiben in diesem Browser.',
  ],
  ['Borders:', 'Fronteras:', 'Frontières :', 'Grenzen:'],
  [
    'Wins by cities typed',
    'Victorias por ciudades escritas',
    'Victoires par villes saisies',
    'Siege nach eingegebenen Städten',
  ],
  [
    'Average cities per win:',
    'Promedio de ciudades por victoria:',
    'Nombre moyen de villes par victoire :',
    'Durchschnittliche Städte pro Sieg:',
  ],
  ['Cities', 'Ciudades', 'Villes', 'Städte'],
  [
    '{cities} cities: {wins} wins',
    '{cities} ciudades: {wins} victorias',
    '{cities} villes : {wins} victoires',
    '{cities} Städte: {wins} Siege',
  ],
  [
    'shortest route',
    'ruta más corta',
    'trajet le plus court',
    'kürzeste Route',
  ],
  [
    'One of the shortest routes',
    'Una de las rutas más cortas',
    'Un des trajets les plus courts',
    'Eine der kürzesten Routen',
  ],
  [
    'Where you’ve hopped',
    'Por dónde has saltado',
    'Où vous avez sauté',
    'Wo du schon warst',
  ],
  [
    'Countries and territories:',
    'Países y territorios:',
    'Pays et territoires :',
    'Länder und Gebiete:',
  ],
  [
    'View countries and territories',
    'Ver países y territorios',
    'Voir les pays et territoires',
    'Länder und Gebiete anzeigen',
  ],
  ['Your route', 'Tu ruta', 'Votre trajet', 'Deine Route'],
  [
    'You found a shorter route!',
    '¡Has encontrado una ruta más corta!',
    'Vous avez trouvé un trajet plus court !',
    'Du hast eine kürzere Route gefunden!',
  ],
  ['gave up after', 'abandono tras', 'abandon après', 'aufgegeben nach'],
  ['in', 'en', 'en', 'in'],
  ['You are in', 'Estás en', 'Vous êtes à', 'Du bist in'],
  ['You are already in', 'Ya estás en', 'Vous êtes déjà à', 'Du bist schon in'],
  ['already tried', 'ya probada', 'déjà essayée', 'schon probiert'],
  [
    'is outside the circle.',
    'está fuera del círculo.',
    'est hors du cercle.',
    'liegt außerhalb des Kreises.',
  ],
  [
    'outside the circle',
    'fuera del círculo',
    'hors du cercle',
    'außerhalb des Kreises',
  ],
  [
    'We couldn’t find that one.',
    'No la hemos encontrado.',
    'Nous ne l’avons pas trouvée.',
    'Die haben wir nicht gefunden.',
  ],
  [
    'Tell us it’s missing',
    'Avísanos de que falta',
    'Signalez-la-nous',
    'Sag uns, dass sie fehlt',
  ],
  ['One good route:', 'Una buena ruta:', 'Un bon trajet :', 'Eine gute Route:'],
  ['Map', 'Mapa', 'Carte', 'Karte'],
  ['City', 'Ciudad', 'Ville', 'Stadt'],
  [
    'Any city in the circle works, not just capitals.',
    'Vale cualquier ciudad del círculo, no solo las capitales.',
    'Toutes les villes du cercle comptent, pas seulement les capitales.',
    'Jede Stadt im Kreis zählt, nicht nur Hauptstädte.',
  ],
  [
    'Type any city or town',
    'Cualquier ciudad o pueblo',
    'N’importe quelle ville',
    'Beliebige Stadt eingeben',
  ],
  [
    'Loading cities…',
    'Cargando ciudades…',
    'Chargement des villes…',
    'Städte werden geladen…',
  ],
  [
    'Did you mean…?',
    '¿Quisiste decir…?',
    'Vouliez-vous dire…?',
    'Meintest du…?',
  ],
  [
    'Could not load the cities.',
    'No se han podido cargar las ciudades.',
    'Impossible de charger les villes.',
    'Die Städte konnten nicht geladen werden.',
  ],
  ['Try again', 'Reintentar', 'Réessayer', 'Erneut versuchen'],
  ['Give up', 'Rendirse', 'Abandonner', 'Aufgeben'],
  ['Give up?', '¿Rendirse?', 'Abandonner ?', 'Aufgeben?'],
  [
    'This ends today’s game as a loss.',
    'La partida de hoy terminará como derrota.',
    'La partie du jour se terminera par une défaite.',
    'Das heutige Spiel endet damit als Niederlage.',
  ],
  ['Keep playing', 'Seguir jugando', 'Continuer à jouer', 'Weiterspielen'],
];

const column = (index: 1 | 2 | 3) =>
  Object.fromEntries(rows.map((row) => [row[0], row[index]]));

export const translations: Translations = {
  es: column(1),
  fr: column(2),
  de: column(3),
};
