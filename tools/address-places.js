// The towns of each country and how an address is written there. They are in one file for each continent, which loads
// when someone chooses a country of it.
import { CONTINENTS } from "./vendor/geonames/index.js";

const LOADERS = {
  africa: () => import("./vendor/geonames/africa.js"),
  asia: () => import("./vendor/geonames/asia.js"),
  europe: () => import("./vendor/geonames/europe.js"),
  "north-america": () => import("./vendor/geonames/north-america.js"),
  oceania: () => import("./vendor/geonames/oceania.js"),
  "south-america": () => import("./vendor/geonames/south-america.js"),
};

const continentOf = (country) => Object.keys(CONTINENTS).find((name) => CONTINENTS[name].split(" ").includes(country));

export const ADDRESS_COUNTRIES = Object.values(CONTINENTS).flatMap((countries) => countries.split(" "));

// "القاهرة/Cairo" has the name in two scripts.
function readName(text) {
  const [local, latin = local] = text.split("/");
  return { local, latin };
}

// "fr:Québec=Montréal|H3B 1A1;Laval|H7N 1A1" is a region where people speak French, and its towns.
function readRegion(line) {
  const [, language, region, towns] = /^(?:([a-zA-Z]+):)?([^=]*)=(.*)$/.exec(line);
  return towns.split(";").map((town) => {
    const [name, ...postcodes] = town.split("|");
    return { language, region: readName(region), name: readName(name), postcodes };
  });
}

export async function loadCountry(country) {
  const { default: countries } = await LOADERS[continentOf(country)]();
  const { towns, ...rest } = countries[country];
  return { ...rest, towns: towns.split("\n").flatMap(readRegion) };
}
