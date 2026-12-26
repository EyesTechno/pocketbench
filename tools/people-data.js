import { below, digits, pick } from "./random.js";
import { twoDigits } from "./texts.js";

// Common names, written by hand and joined at random.
const FIRST = {
  es: (
    "Adrián Aitana Alba Alberto Alejandra Alejandro Alicia Álvaro Ana Andrea Andrés Ángela Antonio Beatriz " +
    "Begoña Carla Carlos Carmen Celia Clara Claudia Cristina Daniel David Diego Eduardo Elena Emilio Enrique " +
    "Eva Fernando Francisco Gabriel Gonzalo Guillermo Hugo Ignacio Inés Irene Iván Jaime Javier Jesús Joaquín " +
    "Jorge José Juan Julia Laura Lorena Lucas Lucía Luis Manuel Marcos María Mario Marta Martín Mateo Miguel " +
    "Mónica Natalia Nerea Noelia Nuria Óscar Pablo Patricia Paula Pedro Pilar Rafael Raquel Raúl Ricardo " +
    "Roberto Rocío Rosa Rubén Sara Sergio Silvia Sofía Sonia Teresa Tomás Valeria Vicente Víctor"
  ).split(" "),
  en: (
    "Aaron Abigail Adam Alice Amanda Amy Andrew Anna Anthony Ashley Benjamin Brandon Brian Caroline Charles " +
    "Charlotte Chloe Christopher Daniel David Diana Dylan Edward Elizabeth Ella Emily Emma Eric Ethan Evan " +
    "Evelyn Frank George Grace Hannah Harry Heather Henry Isaac Jack Jacob James Jason Jennifer Jessica John " +
    "Joseph Joshua Julia Karen Katherine Kevin Laura Lauren Leah Liam Linda Lucy Mark Martha Mary Matthew " +
    "Megan Michael Michelle Natalie Nathan Nicholas Noah Olivia Oscar Patrick Paul Peter Rachel Rebecca " +
    "Richard Robert Ruby Ryan Samantha Samuel Sarah Scott Simon Sophia Stephen Susan Thomas Timothy Victoria " +
    "William Zoe"
  ).split(" "),
};

const LAST = {
  es: (
    "Aguilar Alonso Álvarez Arias Benítez Blanco Bravo Caballero Cabrera Calvo Campos Cano Carmona Carrasco " +
    "Castillo Castro Cortés Crespo Cruz Delgado Díaz Díez Domínguez Durán Esteban Fernández Ferrer Flores " +
    "Fuentes Gallego García Garrido Gil Giménez Gómez González Guerrero Gutiérrez Hernández Herrera Herrero " +
    "Hidalgo Ibáñez Iglesias Jiménez León López Lorenzo Lozano Marín Márquez Martín Martínez Medina Méndez " +
    "Molina Montero Mora Morales Moreno Moya Muñoz Navarro Nieto Núñez Ortega Ortiz Parra Pascual Peña Pérez " +
    "Prieto Ramírez Ramos Rey Reyes Rodríguez Román Romero Rubio Ruiz Sánchez Santana Santiago Santos Sanz " +
    "Serrano Soler Soto Suárez Torres Vargas Vázquez Vega Vicente Vidal"
  ).split(" "),
  en: (
    "Adams Allen Anderson Bailey Baker Barnes Bell Bennett Brooks Brown Bryant Butler Campbell Carter Clark " +
    "Coleman Collins Cook Cooper Cox Davis Edwards Ellis Evans Fisher Foster Gibson Graham Gray Green Griffin " +
    "Hall Hamilton Harris Harrison Hayes Henderson Hill Howard Hughes James Jenkins Johnson Jones Kelly King " +
    "Lee Lewis Long Marshall Martin Mason McDonald Miller Mitchell Moore Morgan Morris Murphy Murray Myers " +
    "Nelson O'Brien Owens Parker Patterson Perry Peterson Phillips Powell Price Reed Reynolds Richardson " +
    "Robinson Rogers Ross Russell Sanders Scott Simmons Smith Stevens Stewart Sullivan Taylor Thompson Turner " +
    "Walker Wallace Ward Watson West White Williams Wilson Wood Wright Young"
  ).split(" "),
};

// People in Spain have two surnames.
export const person = (language) => ({
  first: pick(FIRST[language]),
  last: language === "es" ? `${pick(LAST.es)} ${pick(LAST.es)}` : pick(LAST.en),
});

const plain = (text) =>
  text
    .normalize("NFD")
    .replace(/[^A-Za-z]/g, "")
    .toLowerCase();

// Gets longer numbers when the short ones run out.
export function username({ first, last }, again = 0) {
  const name = plain(first);
  const surname = plain(last.split(" ")[0]);
  const number = again || below(2) ? digits(2 + Math.min(again, 6)) : "";
  return pick([`${name}.${surname}`, `${name[0]}${surname}`, `${name}_${surname}`, `${name}${surname}`]) + number;
}

// RFC 2606 keeps these for examples and tests, so no message reaches anybody: https://www.rfc-editor.org/rfc/rfc2606
export const DOMAINS = ["example.com", "example.org", "example.net"];

// Real towns, each with the start of its postcodes, in streets with made-up names, so that nobody lives there.
const TOWNS = {
  es: [
    ["Madrid", "Madrid", "280"],
    ["Barcelona", "Barcelona", "080"],
    ["Valencia", "Valencia", "460"],
    ["Sevilla", "Sevilla", "410"],
    ["Zaragoza", "Zaragoza", "500"],
    ["Málaga", "Málaga", "290"],
    ["Murcia", "Murcia", "300"],
    ["Palma", "Illes Balears", "070"],
    ["Bilbao", "Bizkaia", "480"],
    ["Alicante", "Alicante", "030"],
    ["Córdoba", "Córdoba", "140"],
    ["Valladolid", "Valladolid", "470"],
    ["A Coruña", "A Coruña", "150"],
    ["Granada", "Granada", "180"],
    ["Oviedo", "Asturias", "330"],
    ["Santander", "Cantabria", "390"],
  ],
  en: [
    ["New York", "NY", "100"],
    ["Los Angeles", "CA", "900"],
    ["Chicago", "IL", "606"],
    ["Houston", "TX", "770"],
    ["Phoenix", "AZ", "850"],
    ["Philadelphia", "PA", "191"],
    ["San Diego", "CA", "921"],
    ["Dallas", "TX", "752"],
    ["Seattle", "WA", "981"],
    ["Denver", "CO", "802"],
    ["Boston", "MA", "021"],
    ["Atlanta", "GA", "303"],
    ["Miami", "FL", "331"],
    ["Portland", "OR", "972"],
  ],
};

const STREETS = {
  es: [
    "Calle de la Prueba",
    "Calle del Ejemplo",
    "Calle Inventada",
    "Avenida de los Datos Falsos",
    "Plaza del Formulario",
    "Calle Sin Nombre Real",
    "Paseo de la Variable",
    "Calle del Botón Azul",
    "Avenida del Punto y Coma",
    "Calle de la Tecla Perdida",
    "Ronda del Cursor",
    "Travesía del Error",
  ],
  en: [
    "Example Street",
    "Sample Avenue",
    "Placeholder Road",
    "Test Data Lane",
    "Mockup Drive",
    "Imaginary Boulevard",
    "Semicolon Street",
    "Blue Button Road",
    "Lost Key Lane",
    "Variable Way",
    "Cursor Court",
    "Error Avenue",
  ],
};

export function address(language) {
  const [city, region, start] = pick(TOWNS[language]);
  const number = 1 + below(language === "es" ? 150 : 9999);
  const street = pick(STREETS[language]);
  return {
    address:
      language === "es"
        ? `${street} ${number}${below(2) ? `, ${1 + below(9)}.º ${pick("ABCD")}` : ""}`
        : `${number} ${street}${below(3) ? "" : `, Apt ${1 + below(40)}`}`,
    // From 01 up: 000 and 00 are not in use everywhere.
    city,
    region,
    postcode: start + twoDigits(1 + below(9)),
    country: language === "es" ? "ES" : "US",
  };
}

// The formats of the tools that write whole records.
export const RECORDS = { json: { en: "JSON", es: "JSON" }, csv: { en: "CSV", es: "CSV" } };
