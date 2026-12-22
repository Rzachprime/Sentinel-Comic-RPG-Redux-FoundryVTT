
import { compareCreationEntries, displaySource, normalizeSearch } from "./compendium-browser-index.js";

const clean = value => typeof value === "string" ? value.trim() : "";
export const VILLAIN_DICE = Object.freeze(["d4","d6","d8","d10","d12"]);
const knownDie = value => VILLAIN_DICE.includes(value);

export function readVillainApproachDice(doc) {
    const dice = doc?.type === "villainApproach" ? doc.flags?.scrpg?.approachDice : null;
    if (!dice || typeof dice !== "object" || Array.isArray(dice)) return null;
    const powers = Array.isArray(dice.powers) ? dice.powers.filter(knownDie) : [];
    const qualities = Array.isArray(dice.qualities) ? dice.qualities.filter(knownDie) : [];
    const roleplaying = knownDie(dice.roleplaying) ? dice.roleplaying : null;
    return powers.length || qualities.length || roleplaying ? {powers,qualities,roleplaying} : null;
}

export function readVillainArchetypeDice(doc) {
    const rows = doc?.type === "villainArchetype" ? doc.flags?.scrpg?.statusRows : null;
    return Array.isArray(rows) ? rows.filter(row => clean(row?.name) && knownDie(row.die))
        .map(({name,die}) => ({name,die})) : [];
}
export const observesVillainDocument = (doc,user=game.user) =>
    doc?.visible===true && (!doc.testUserPermission || doc.testUserPermission(user,"OBSERVER"));

export function villainCreationKind(item) {
    if (["villainApproach", "villainArchetype"].includes(item?.type)) return item.type;
    if (item?.type !== "ability") return null;
    const flags = item.flags?.scrpg ?? {};
    if (flags.audience && flags.audience !== "villain") return null;
    if (item.system?.aux !== "villain" && flags.audience !== "villain" && !flags.villainGroup) return null;
    return ({upgrade:"Upgrade",mastery:"Mastery"})[normalizeSearch(flags.villainGroup)] ?? "Ability";
}

export function villainCreationRow(doc, uuid=doc?.uuid, packLabel="World Items") {
    const kind = villainCreationKind(doc);
    if (!kind || !uuid || !clean(doc.name)) return null;
    const f = doc.flags?.scrpg ?? {};
    const page = Number.isSafeInteger(f.page) && f.page>0 ? f.page : null;
    const originalSource = displaySource(f.source,"");
    const category = clean(f.category);
    const source = originalSource || packLabel;
    const reference = source + (page ? " · p. "+page : "");
    const origin = clean(doc._stats?.compendiumSource) || clean(doc.flags?.core?.sourceId);
    return {uuid, name:doc.name, kind, category, source, originalSource, page, reference, origin,
        pack:uuid.startsWith("Compendium.")};
}

export function distinctVillainEntries(rows, preferred) {
    const ordered = [...rows].sort((a,b) => Number(b.uuid===preferred)-Number(a.uuid===preferred)
        || Number(b.pack)-Number(a.pack) || a.uuid.localeCompare(b.uuid));
    const ids = new Set();
    const printed = new Set();
    return ordered.filter(row => {
        const id = row.origin || row.uuid;
        const key = row.originalSource && row.page ? [
            row.kind, normalizeSearch(row.name), normalizeSearch(row.originalSource), row.page, normalizeSearch(row.category)
        ].join("|") : "";
        if (ids.has(id) || (key && printed.has(key))) return false;
        ids.add(id);
        if (key) printed.add(key);
        return true;
    }).sort(compareCreationEntries);
}

const FIELDS = ["flags.scrpg.source","flags.scrpg.page","flags.scrpg.category","flags.scrpg.audience",
    "flags.scrpg.villainGroup","flags.core.sourceId","_stats.compendiumSource","system.aux"];

export async function villainCreationCatalog() {
    const entries = [];
    for (const pack of game.packs ?? []) {
        if (!observesVillainDocument(pack) || pack.documentName !== "Item") continue;
        let index;
        try {index=await pack.getIndex({fields:FIELDS});}
        catch {continue;}
        if (!observesVillainDocument(pack)) continue;
        for (const item of index) {
            const row=villainCreationRow(item,pack.getUuid?.(item._id) ??
                ["Compendium",pack.collection,"Item",item._id].join("."),pack.metadata.label);
            if (row) entries.push(row);
        }
    }
    for (const item of game.items ?? []) {
        if (!observesVillainDocument(item)) continue;
        const row=villainCreationRow(item);
        if (row) entries.push(row);
    }
    return entries;
}

export function villainAbilitiesFor(rows, profile, prefix) {
    if (!profile) return [];
    const category=normalizeSearch(prefix+" "+profile.name);
    return rows.filter(row=>row.kind==="Ability" && normalizeSearch(row.category)===category
        && (!profile.originalSource || row.originalSource===profile.originalSource));
}
