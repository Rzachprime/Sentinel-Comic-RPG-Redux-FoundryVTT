import { actorDefaults, actorHtmlPaths } from "./actor-contracts.js";
import { itemDefaults, itemHtmlPaths } from "./item-contracts.js";

// Preserve the saved document fields while constructing each model from its own contract.
export const MODEL_DEFAULTS = {Actor:actorDefaults,Item:itemDefaults};
export const HTML_PATHS = {Actor:actorHtmlPaths,Item:itemHtmlPaths};
