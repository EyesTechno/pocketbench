// Words that join the others or say nothing about the tool: "convert hex to rgb online free".
export const EMPTY = new Set(
  (
    "a an and any app by do does for free from how i in is it into me my of on online or that the this to tool using " +
    "what with " +
    "al algo app como con cual de del desde el en es estamos estoy gratis herramienta la las lo los mi mis o para por que se si su " +
    "un una unos unas web y"
  ).split(" "),
);

// Words for the same thing to do. Tools say what they do with one of them, and people search with any other.
const FAMILIES = [
  "generate generator generators create creator make maker build builder generar generador generadores genera crear " +
    "creador crea hacer " +
    "random fake mock dummy sample test faker aleatorio aleatoria aleatorios aleatorias falso falsa falsos falsas " +
    "prueba ejemplo inventado inventados azar",
  "convert converter conversion change transform translate turn convertir convierte conversor convertidor conversion " +
    "pasar pasa cambiar transformar traducir",
  "decode decoder read reader view viewer preview previewer lookup parse parser open inspect inspector understand explain explainer descodificar " +
    "descodifica decodificar decodificador leer lee lector ver mira visor previsualizar abrir analizar analizador entender " +
    "interpretar explicar inspeccionar",
  "encode encoder codificar codifica codificador",
  "check checker validate validator validation verify verifier lint linter test tester testing try comprobar comprueba " +
    "comprobador evaluator evaluar debugger validar validador verificar verificador probar probador revisar",
  "format formatter formatting beautify beautifier pretty prettier prettify prettifier tidy indent formatear formateador " +
    "ordena embellecer legible bonito",
  "minify minifier compress compressor shrink uglify minificar minificador comprimir comprime compresor compacto reducir",
  "decompress uncompress unzip descomprimir",
  "calculate calculator compute calcular calculadora calculo",
  "count counter counting contar cuenta contador",
  "compare comparer comparison difference differences diff comparar comparador diferencia diferencias",
  "remove delete remover clear strip clean cleaner quitar quita eliminar borrar limpiar",
  "find finder search buscar busca encontrar",
  "fix fixer repair correct arreglar arregla corregir reparar",
  "merge merger join combine unir une juntar junta combinar fusionar agrupar aggregate aggregator",
  "split splitter divide separate dividir separar partir cortar",
  "edit editor editar",
  "sort sorter order reorder rearrange organize ordenar reordenar organizar",
  "escape unescape escapar",
];

// These say nothing that tells one tool from another.
const VAGUE = "text string file data value code texto cadena archivo fichero datos valor codigo textos archivos".split(
  " ",
);

const families = FAMILIES.map((family) => family.split(" "));
const helpful = new Set([...VAGUE, ...families.flat()]);

// A word that helps to choose among tools, but that a tool can do without: "cron generator" is still about cron.
export const isOptional = (word) => helpful.has(word);

// The other words for what this one asks to do.
export function sameAction(word) {
  const others = families.filter((family) => family.includes(word)).flat();
  return [...new Set(others)].filter((other) => other !== word);
}
