import { same } from "./texts.js";

// What the page shows beside a tool: something that is good to know and more examples, with the values of its fields.
// It only makes sense for tools with more to say than their description and their own example.
export default {
  json: {
    text: {
      en: "Numbers with many digits stay as they are, although JavaScript would round them.",
      es: "Los números con muchas cifras se quedan como están, aunque JavaScript los redondearía.",
    },
  },
  toml: {
    text: {
      en:
        "It reads TOML 1.1. A program that only knows 1.0 refuses times without seconds, and tables in { } with " +
        "several lines or a comma at the end.",
      es:
        "Lee TOML 1.1. Un programa que solo conoce la 1.0 no admite horas sin segundos, ni tablas entre { } con " +
        "varias líneas o una coma al final.",
    },
  },
  jsonPath: {
    examples: [
      {
        name: { en: "One value", es: "Un valor" },
        values: {
          path: "$.books[0].title",
          text: '{"books":[{"title":"Emma","price":8},{"title":"Dune","price":12}]}',
        },
      },
      {
        name: { en: "All the prices", es: "Todos los precios" },
        values: {
          path: "$.books[*].price",
          text: '{"books":[{"title":"Emma","price":8},{"title":"Dune","price":12}]}',
        },
      },
      {
        name: { en: "Anywhere inside", es: "En cualquier nivel" },
        values: { path: "$..title", text: '{"books":[{"title":"Emma"}],"next":{"title":"Dune"}}' },
      },
    ],
  },
  pdfPages: {
    text: {
      en:
        "Nothing is drawn again, so text, fonts and pictures stay as they were. Links, bookmarks, forms and layers " +
        "stay too, and the result says what does not.",
      es:
        "No se vuelve a dibujar nada, así que el texto, las fuentes y las imágenes quedan como estaban. También se " +
        "conservan los enlaces, los marcadores, los formularios y las capas, y el resultado dice lo que no.",
    },
  },
  keyPair: {
    text: {
      en:
        "The private key has no passphrase. For SSH, save it in ~/.ssh, run chmod 600 on it, and add a passphrase " +
        "with ssh-keygen -p -f and its name. The public key is the one to give to servers and to GitHub.",
      es:
        "La clave privada no tiene contraseña. Para SSH, guárdala en ~/.ssh, ejecuta chmod 600 sobre ella y ponle " +
        "una contraseña con ssh-keygen -p -f y su nombre. La pública es la que se da a los servidores y a GitHub.",
    },
  },
  jwt: {
    text: {
      en:
        "The claims are only encoded, not encrypted: anyone who has the token can read them. Without the key " +
        "you see what it says, not who wrote it.",
      es:
        "Los datos solo están codificados, no cifrados: quien tenga el token puede leerlos. Sin la clave ves " +
        "lo que dice, no quién lo escribió.",
    },
  },
  base64: {
    text: {
      en: "Base64 does not protect anything: it only writes bytes with letters. The result is a third longer.",
      es: "Base64 no protege nada: solo escribe bytes con letras. El resultado ocupa un tercio más.",
    },
  },
  hash: {
    text: {
      en:
        "Do not store passwords with these hashes: they are fast to guess. Use bcrypt, scrypt or Argon2. SHA-1 " +
        "is only here for old systems.",
      es:
        "No guardes contraseñas con estos hashes: son rápidos de adivinar. Usa bcrypt, scrypt o Argon2. SHA-1 " +
        "solo está por los sistemas antiguos.",
    },
  },
  checksum: {
    text: {
      en:
        "They find accidental changes. Someone can prepare a different text with the same MD5, so do not use " +
        "it for security.",
      es:
        "Detectan cambios accidentales. Alguien puede preparar otro texto con el mismo MD5: no lo uses para " +
        "seguridad.",
    },
  },
  iban: {
    text: {
      en:
        "The bank is always a code of zeros, or TEST. No bank in Spain or Germany has such a code, so those accounts " +
        "cannot exist. In other countries we have not confirmed it: do not send money to them. In Costa Rica, " +
        "Denmark, Faroe Islands, Greenland, Russia and Sweden the IBAN is right, but a program that also checks the " +
        "digit of the bank can refuse it.",
      es:
        "El banco es siempre un código de ceros, o TEST. Ningún banco de España ni de Alemania tiene un código así, " +
        "de modo que esas cuentas no pueden existir. En los demás países no lo hemos confirmado: no les envíes " +
        "dinero. En Costa Rica, Dinamarca, Islas Feroe, Groenlandia, Rusia y Suecia el IBAN es correcto, pero un " +
        "programa que además compruebe el dígito del banco puede rechazarlo.",
    },
  },
  addresses: {
    text: {
      en:
        "A town has no postcode here when its country does not use them, or when no open list has it: we never make " +
        "one up. In a few languages the streets only have plain names, such as Test Street. Towns and postcodes: " +
        "GeoNames.org (CC BY 4.0) and Wikidata. The British ones contain Royal Mail data © Royal Mail copyright and " +
        "database right 2026.",
      es:
        "Una ciudad sale aquí sin código postal si su país no los usa o si ninguna lista abierta lo tiene: nunca nos " +
        "lo inventamos. En algunos idiomas las calles solo tienen nombres sencillos, como «calle de Prueba». Ciudades " +
        "y códigos: GeoNames.org (CC BY 4.0) y Wikidata. Los británicos contienen datos de Royal Mail © Royal Mail " +
        "copyright and database right 2026.",
    },
  },
  phones: {
    text: {
      en:
        "The United States, Canada, Puerto Rico, the United Kingdom, France, Germany and Ireland keep numbers for " +
        "fiction, and only those are used. Some programs refuse them. In any other country, a number here can belong " +
        "to a real person.",
      es:
        "Estados Unidos, Canadá, Puerto Rico, Reino Unido, Francia, Alemania e Irlanda reservan números para la " +
        "ficción, y solo se usan esos. Algunos programas no los aceptan. En cualquier otro país, un número de aquí " +
        "puede ser de una persona real.",
    },
  },
  uuid: {
    text: {
      en:
        "Version 7 starts with the date, so new rows go together in a database index. It also shows when each " +
        "one was created.",
      es:
        "La versión 7 empieza por la fecha, así que las filas nuevas quedan juntas en el índice de una base de " +
        "datos. También muestra cuándo se creó cada uno.",
    },
  },
  password: {
    text: {
      en: "Length matters more than odd characters. A password manager saves you from remembering it.",
      es: "La longitud importa más que los caracteres raros. Un gestor de contraseñas te evita recordarla.",
    },
  },
  cron: {
    text: {
      en: "If both the day of the month and the day of the week are set, it runs when either one matches.",
      es: "Si pones día del mes y día de la semana, se ejecuta cuando coincide cualquiera de los dos.",
    },
    examples: [
      { name: { en: "Every 15 minutes", es: "Cada 15 minutos" }, values: { text: "*/15 * * * *" } },
      {
        name: { en: "Monday to Friday at 9:00", es: "De lunes a viernes a las 9:00" },
        values: { text: "0 9 * * 1-5" },
      },
      { name: { en: "The first of each month", es: "El primero de cada mes" }, values: { text: "0 0 1 * *" } },
    ],
  },
  regex: {
    examples: [
      {
        name: { en: "Dates, by parts", es: "Fechas, por partes" },
        values: {
          pattern: "(?<year>\\d{4})-(?<month>\\d\\d)-(?<day>\\d\\d)",
          flags: "g",
          text: "From 2024-02-29 to 2025-01-31",
          mode: "find",
        },
      },
      {
        name: { en: "Swap two words", es: "Cambiar el orden de dos palabras" },
        values: {
          pattern: "(\\w+), (\\w+)",
          flags: "g",
          text: "Lovelace, Ada\nHopper, Grace",
          mode: "replace",
          replacement: "$2 $1",
        },
      },
      {
        name: { en: "Spaces at the end of lines", es: "Espacios al final de las líneas" },
        values: { pattern: "[ \\t]+$", flags: "gm", text: "one  \ntwo\nthree\t", mode: "replace", replacement: "" },
      },
    ],
  },
  color: {
    examples: ["rgb(0 128 255)", "hsl(200 80% 40%)", "oklch(0.7 0.15 150)", "#0f766ecc"].map((text) => ({
      name: same(text),
      values: { text },
    })),
  },
  timestamp: {
    text: {
      en: "A Unix timestamp counts seconds since 1970 in UTC, and JavaScript counts milliseconds.",
      es: "Una marca de tiempo Unix cuenta segundos desde 1970 en UTC, y JavaScript cuenta milisegundos.",
    },
    examples: ["1700000000000", "2024-02-29T12:00:00+02:00"].map((text) => ({ name: same(text), values: { text } })),
  },
  cidr: { examples: ["192.168.0.0/16", "10.20.30.40/29"].map((text) => ({ name: same(text), values: { text } })) },
  percentages: {
    text: {
      en:
        "Decimals can have a point or a comma. From 4% to 5% there is one percentage point, but it is a rise of " +
        "25%. After a 20% discount, adding 20% does not bring the price back.",
      es:
        "Los decimales pueden llevar coma o punto. Del 4 % al 5 % hay un punto porcentual, pero es una subida del " +
        "25 %. Tras rebajar un 20 %, sumar un 20 % no devuelve el precio.",
    },
    examples: [
      [{ en: "20% off 49.90", es: "49,90 con un 20 % menos" }, "20", "49.90"],
      [{ en: "A rise from 60 to 75", es: "Una subida de 60 a 75" }, "60", "75"],
      [{ en: "121 with 21% VAT included", es: "121 con un 21 % de IVA incluido" }, "21", "121"],
    ].map(([name, x, y]) => ({ name, values: { x, y } })),
  },
  semver: {
    examples: [
      ["^1.2.0", "1.2.0\n1.9.3\n2.0.0"],
      ["~1.2.0", "1.2.9\n1.3.0"],
      [">=1.0.0 <2.0.0 || 3.x", "0.9.0\n1.5.0\n3.1.4"],
    ].map(([range, text]) => ({ name: same(range), values: { range, text } })),
  },
  url: {
    text: {
      en: "The part after # never reaches the server.",
      es: "La parte que va detrás de # nunca llega al servidor.",
    },
  },
  urlEncode: {
    text: {
      en: "Encode each value on its own, not the whole address: otherwise its & and = change the meaning.",
      es: "Codifica cada valor por separado, no la dirección entera: si no, sus & y = cambian el significado.",
    },
  },
  diff: {
    text: {
      en: "The result is a unified diff, the format that patch reads and git shows.",
      es: "El resultado es un diff unificado, el formato que lee patch y muestra git.",
    },
  },
  documents: {
    text: {
      en:
        "It is the page of unbinary, another tool of ours. The files are read in your browser and are not sent " +
        "anywhere. To print, open it on its own page. It also works in git and as an MCP server: " +
        "github.com/EyesTechno/unbinary.",
      es:
        "Es la página de unbinary, otra herramienta nuestra. Los archivos se leen en tu navegador y no se " +
        "envían a ningún sitio. Para imprimir, ábrela en su propia página. También funciona en git y como " +
        "servidor MCP: github.com/EyesTechno/unbinary.",
    },
  },
  css: {
    text: {
      en:
        "The result is compared with the original in this browser, and you only get it if both do the same. It does " +
        "not read SCSS or Less. Minified, only the comments that start with /*! stay.",
      es:
        "El resultado se compara con el original en este navegador, y solo lo recibes si los dos hacen lo mismo. No " +
        "lee SCSS ni Less. Al minificar solo quedan los comentarios que empiezan por /*!.",
    },
  },
  htmlToMarkdown: {
    text: {
      en:
        "Copy a part of a page or a document and paste it here: its format comes with it. Markdown has no colors, " +
        "sizes, videos or forms, so they are left out, and a cell that takes several places leaves the others empty.",
      es:
        "Copia una parte de una página o de un documento y pégala aquí: su formato viene con ella. Markdown no tiene " +
        "colores, tamaños, vídeos ni formularios, así que se quitan, y una celda que ocupa varios sitios deja vacíos " +
        "los demás.",
    },
  },
  gzip: {
    text: {
      en:
        "Servers send text in gzip, so the size after the arrow is close to what a visitor downloads. When it opens " +
        "something, it finds the format by itself. It does not read ZIP or Brotli.",
      es:
        "Los servidores envían los textos en gzip, así que el tamaño tras la flecha se acerca a lo que descarga un " +
        "visitante. Al abrir algo, averigua el formato. No lee ZIP ni Brotli.",
    },
  },
  plantuml: {
    text: {
      en:
        "GitHub also draws Mermaid in issues and comments, and so do GitLab, Notion and Obsidian. This page only " +
        "writes its text. To convert a whole folder, or the diagrams inside Markdown files, there is a command: " +
        "npx github:EyesTechno/puml2mermaid",
      es:
        "GitHub también dibuja Mermaid en las incidencias y los comentarios, igual que GitLab, Notion y Obsidian. " +
        "Esta página solo escribe su texto. Para convertir una carpeta entera, o los diagramas que hay dentro de " +
        "archivos Markdown, hay una orden: npx github:EyesTechno/puml2mermaid",
    },
    examples: [
      {
        name: { en: "Classes", es: "Clases" },
        values: {
          text: `@startuml
abstract class Item {
  # title : String
  + {abstract} days() : int
}
class Book
Item <|-- Book
Member "1" o-- "0..5" Item : borrows
@enduml`,
        },
      },
      {
        name: { en: "Activity", es: "Actividad" },
        values: {
          text: `@startuml
start
:Read the order;
if (In stock?) then (yes)
  :Send it;
else (no)
  :Tell the customer;
endif
stop
@enduml`,
        },
      },
      {
        name: { en: "Mind map", es: "Mapa mental" },
        values: {
          text: `@startmindmap
* Flower shop
** Sell
*** On the web
*** At the market
left side
** Deliver
*** By bicycle
@endmindmap`,
        },
      },
      {
        name: { en: "C4 containers", es: "Contenedores de C4" },
        values: {
          text: `@startuml
!include <C4/C4_Container>
Person(ada, "Customer")
System_Boundary(shop, "Shop") {
  Container(web, "Web shop", "Node.js", "Takes the orders")
  ContainerDb(orders, "Orders", "PostgreSQL")
}
Rel(ada, web, "Buys", "HTTPS")
Rel(web, orders, "Saves")
@enduml`,
        },
      },
    ],
  },
  dockerRun: {
    text: {
      en:
        "Paste several commands, one after another, and they go in the same file. An option without an equivalent " +
        "is explained at the top. Volumes keep their name, so what is already in them is still there.",
      es:
        "Pega varias órdenes, una tras otra, y van al mismo archivo. Una opción sin equivalente se explica al " +
        "principio. Los volúmenes conservan su nombre, así que lo que ya tienen sigue ahí.",
    },
  },
  shareTags: {
    text: {
      en:
        "The tags go inside <head>, and the site has to send them: most networks do not run the scripts of a page. They " +
        "also keep what they saw, so after a change ask for it again in their own page for that. The cards here are " +
        "close to the real ones, but each network has its own.",
      es:
        "Las etiquetas van dentro de <head>, y tiene que enviarlas el sitio: la mayoría de redes no ejecutan los " +
        "scripts de una página. Además guardan lo que vieron: tras un cambio, pídelo otra vez en la página que tienen " +
        "para eso. Las tarjetas de aquí se parecen a las reales, pero cada red tiene la suya.",
    },
  },
  crop: {
    text: {
      en:
        "Drag from the middle to mark a part, and then move it or its edges. A PNG loses no quality. The new file " +
        "does not have the location or the other hidden data of a photo.",
      es:
        "Arrastra desde el centro para marcar una parte, y luego muévela o cambia sus bordes. Un PNG no pierde " +
        "calidad. El archivo nuevo no lleva la ubicación ni los otros datos ocultos de una foto.",
    },
  },
  contrast: {
    text: {
      en: "WCAG asks for 4.5 in normal text and 3 in large text, icons and the edges of controls.",
      es: "WCAG pide 4,5 en el texto normal y 3 en el texto grande, los iconos y los bordes de los controles.",
    },
  },
  totp: {
    text: {
      en: "The secret is as valuable as the password. Here it stays in the memory of this page until you close it.",
      es: "El secreto vale tanto como la contraseña. Aquí se queda en la memoria de esta página hasta que la cierras.",
    },
  },
};
