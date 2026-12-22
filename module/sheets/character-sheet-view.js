import {traitBindingTags} from "../ability-bindings.js";
import {isCustomHeroAbility} from "../hero-creation-catalog.js";
import {powerlessAbilityAllowed} from "../hero-powerless.js";
import {heroRollPicks} from "../hero-roll-traits.js";
import {inherentBoostSetup} from "../inherent-boost.js";

const characterItems=["ability","power","quality","heroMinion","minionForm","mod","villainStatus"];
const capital=key=>key[0].toUpperCase()+key.slice(1);
const enrichmentFields=[
    ["enrichedCostume",["costume"]],
    ...["main","green1","green2","yellow1","yellow2","red1"].map(mode=>[
        "enrichedModeDescription"+capital(mode),["modeDescription",mode]
    ]),
    ...["first","second"].flatMap(slot=>["roleplaying","minorTwist","majorTwist"].map(field=>[
        "enriched"+capital(slot)+"Principle"+capital(field),[slot+"Principle",field]
    ]))
];

export async function enrichHeroFields(system,enrich) {
    return Object.fromEntries(await Promise.all(enrichmentFields.map(async ([key,path])=>{
        const value=path.reduce((obj,segment)=>obj?.[segment],system);
        return [key,await enrich(value ?? "")];
    })));
}

export function groupCharacterItems(items,types=characterItems,treat=item=>item) {
    const buckets=Object.fromEntries(types.map(type=>[type,[]]));
    for(const item of items) if(Object.hasOwn(buckets,item.type)) buckets[item.type].push(treat(item));
    return buckets;
}

export function characterSheetItems(actor,items) {
    if (actor.type!=="hero") return groupCharacterItems(items);
    const picks=heroRollPicks(actor);
    return groupCharacterItems(items,characterItems,item=>{
        const id=item._id ?? item.id;
        if (item.type==="power" || item.type==="quality") {
            const selected=id===picks.first ? "power" : id===picks.second ? "quality" : null;
            return {...item,system:{...item.system,selected}};
        }
        if (item.type!=="ability") return item;
        return {...item,inherentBoost:inherentBoostSetup(item),
            powerlessBlocked:!powerlessAbilityAllowed(actor,item),
            hasTraitBindings:traitBindingTags(item.system.gameText).length>0,
            isCustomHeroAbility:isCustomHeroAbility(actor.items.get?.(id) ?? item)};
    });
}
