// Why puml2mermaid could not convert something, in plain words and in both languages. It gives its reasons in English.

// Those that say little to someone who only sees this page, or that have a way out.
const IN_ENGLISH = {
  "the file is not read, so what it defines is missing":
    "other files are not read, so what it defines is missing. Paste its text in place of this line",
  "nothing is downloaded, so what it defines is missing":
    "nothing is downloaded, so what it defines is missing. Paste its text in place of this line",
  "this text is not recognised as PlantUML. If it is, write @startuml before it and @enduml after it":
    "this text is not recognized as PlantUML. If it is, write @startuml before it and @enduml after it",
  "this part of the preprocessor is not supported": "this kind of variable, function or macro is not supported",
  "this kind of diagram is not supported yet":
    "this is not a diagram that can be converted. The kinds are sequence, class, object, entity, state, component, " +
    "deployment, use case, activity, C4, mind map and work breakdown",
};

const IN_SPANISH = {
  "Mermaid 11.4 draws only the last of the lines that join a thing with itself":
    "Mermaid 11.4 solo dibuja la última de las líneas que unen algo consigo mismo",
  "Mermaid 11.4 has no arrows with half a head": "Mermaid 11.4 no tiene flechas con media punta",
  "Mermaid can only join a note to a class": "Mermaid solo puede unir una nota a una clase",
  "Mermaid cannot count from 0, so it counts from 1": "Mermaid no puede contar desde 0, así que cuenta desde 1",
  "Mermaid cannot format the numbers": "Mermaid no puede dar formato a los números",
  "Mermaid cannot join packages in a class diagram": "Mermaid no puede unir paquetes en un diagrama de clases",
  "Mermaid does not have this end of a line": "Mermaid no tiene esta punta de línea",
  "Mermaid has no association classes, so it is joined to both ends":
    "Mermaid no tiene clases de asociación, así que va unida a los dos extremos",
  "Mermaid has no boxes inside others, so only the inner ones are drawn":
    "Mermaid no tiene cajas dentro de otras, así que solo se dibujan las de dentro",
  "Mermaid has no circle at the end of a message": "Mermaid no tiene un círculo en la punta de un mensaje",
  "Mermaid has no cross at the start of a message": "Mermaid no tiene una cruz al principio de un mensaje",
  "Mermaid has no description for a state with others inside":
    "Mermaid no tiene descripción para un estado con otros dentro",
  "Mermaid has no frame around the diagram": "Mermaid no tiene marco alrededor del diagrama",
  "Mermaid has no header or footer": "Mermaid no tiene encabezado ni pie",
  "Mermaid has no header, footer or caption": "Mermaid no tiene encabezado, pie ni título de figura",
  "Mermaid has no headings between members": "Mermaid no tiene títulos entre los miembros",
  "Mermaid has no history, so it is a normal state": "Mermaid no tiene historial, así que es un estado normal",
  "Mermaid has no legend": "Mermaid no tiene leyenda",
  "Mermaid has no pages, so all of them are in the same drawing":
    "Mermaid no tiene páginas, así que todas van en el mismo dibujo",
  "Mermaid has no stereotypes for packages": "Mermaid no tiene estereotipos para los paquetes",
  "Mermaid has no text next to the end of a fork": "Mermaid no tiene texto junto al final de una bifurcación",
  "Mermaid has no text on the line of a note": "Mermaid no tiene texto en la línea de una nota",
  "Mermaid has no triangle for the direction in which the text is read":
    "Mermaid no tiene un triángulo para el sentido en que se lee el texto",
  "Mermaid joins the whole class, and not one of its members": "Mermaid une la clase entera, y no uno de sus miembros",
  "Mermaid needs a state for each note": "Mermaid necesita un estado para cada nota",
  "Mermaid only separates regions inside a state": "Mermaid solo separa regiones dentro de un estado",
  "a [*] with only hidden lines is not drawn": "un [*] que solo tiene líneas ocultas no se dibuja",
  "it goes to a note that is not drawn": "va a una nota que no se dibuja",
  "it has no participant at its ends, so it is not drawn":
    "no tiene ningún participante en sus extremos, así que no se dibuja",
  "it is drawn at the top, not where it is created": "se dibuja arriba, no donde se crea",
  "it is empty, so it is not drawn": "está vacío, así que no se dibuja",
  "it is outside a block": "está fuera de un bloque",
  "it is used again after its end, so the end is not drawn":
    "se vuelve a usar después de su final, así que el final no se dibuja",
  "it was not active": "no estaba activo",
  "its macros make a text without end, or almost": "sus macros crean un texto sin fin, o casi",
  "not understood": "no se entiende",
  "nothing is downloaded, so what it defines is missing":
    "no se descarga nada, así que falta lo que define. Pega su texto en lugar de esta línea",
  "nothing is hidden": "no se oculta nada",
  "the end of a participant is not drawn": "el final de un participante no se dibuja",
  "the file is not read, so what it defines is missing":
    "no se leen otros archivos, así que falta lo que define. Pega su texto en lugar de esta línea",
  "the formula is not drawn, and its code is written": "la fórmula no se dibuja y se escribe su código",
  "the library of PlantUML is not here, so what it defines is missing":
    "la biblioteca de PlantUML no está aquí, así que falta lo que define",
  "the mind maps of Mermaid have no title": "los mapas mentales de Mermaid no tienen título",
  "the picture is not kept": "la imagen no se conserva",
  "the web address is not kept": "la dirección web no se conserva",
  "there is no block to end": "no hay ningún bloque que terminar",
  "there is no line for this note": "no hay ninguna línea para esta nota",
  "there is no loop open here": "aquí no hay ningún bucle abierto",
  "there is no message to return from": "no hay ningún mensaje al que responder",
  "there is no step before it": "no hay ningún paso antes",
  "there is nothing to close": "no hay nada que cerrar",
  "there is nothing to draw": "no hay nada que dibujar",
  "there is nothing with that name": "no hay nada con ese nombre",
  "this block has no end": "este bloque no tiene final",
  "this diagram is already in Mermaid": "este diagrama ya está en Mermaid",
  "this kind of diagram is not supported yet":
    "esto no es un diagrama que se pueda convertir. Los tipos son secuencia, clases, objetos, entidades, estados, " +
    "componentes, despliegue, casos de uso, actividad, C4, mapa mental y desglose del trabajo",
  "this part of the preprocessor is not supported": "este tipo de variable, función o macro no se admite",
  "this text is not recognised as PlantUML. If it is, write @startuml before it and @enduml after it":
    "este texto no se reconoce como PlantUML. Si lo es, escribe @startuml antes y @enduml después",
};

// Those that repeat a word of the diagram.
const WITH_WORDS_IN_SPANISH = [
  [/^there is no "(.+)" open here$/, 'aquí no hay ningún "$1" abierto'],
  [/^<<(.+)>> is not drawn$/, "<<$1>> no se dibuja"],
  [
    /^Mermaid 11 has no labels for packages, so this one is drawn as (.+)$/,
    "Mermaid 11 no tiene etiquetas para los paquetes, así que este se dibuja como $1",
  ],
  [/^it has more than (.+) blocks inside each other$/, "tiene más de $1 bloques unos dentro de otros"],
  [/^the package (.+) has no new classes, so it is not drawn$/, "el paquete $1 no tiene clases nuevas y no se dibuja"],
  [/^Mermaid has no "else" in "(.+)", so the block became "alt"$/, 'Mermaid no tiene "else" en "$1": ahora es "alt"'],
  [/^Mermaid has no <<(.+)>>, so it is a normal state$/, "Mermaid no tiene <<$1>>, así que es un estado normal"],
  [/^(@start\w+) diagrams are not supported yet$/, "los diagramas $1 no se admiten todavía"],
];

function inSpanish(reason) {
  if (Object.hasOwn(IN_SPANISH, reason)) return IN_SPANISH[reason];
  const [pattern, text] = WITH_WORDS_IN_SPANISH.find(([known]) => known.test(reason)) ?? [];
  return pattern && reason.replace(pattern, text);
}

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);

// `es` is missing if puml2mermaid has a new reason. In that case it is better in English than nowhere.
export function explainReason(reason) {
  const en = IN_ENGLISH[reason] ?? reason;
  return { en: capitalize(en), es: capitalize(inSpanish(reason) ?? en) };
}
