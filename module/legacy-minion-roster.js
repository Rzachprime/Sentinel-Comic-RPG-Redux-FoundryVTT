/** Group keys are a persisted contract for the original Minion Roster. */
export const LEGACY_MINION_KEYS=Object.freeze("one two three four five six seven eight nine ten".split(" "));

export async function legacyMinionRosterView(actor, enrichDescription) {
    const {groups,groupName,typicalDie}=actor.system;
    const active=Number(groups);
    const options=LEGACY_MINION_KEYS.map((key,index)=>{
        const number=index+1;
        return {number,name:groupName?.[key] ?? "",selected:number===active};
    });
    const key=LEGACY_MINION_KEYS[active-1];
    if (!key) return {options};
    const forms=[],minions=[];
    for (const entry of actor.items) {
        if (Number(entry.system.group)!==active) continue;
        if (entry.type==="minionForm") {
            forms.push({id:entry.id,name:entry.name,description:await enrichDescription(entry)});
        } else if (entry.type==="heroMinion") {
            minions.push({id:entry.id,name:entry.name,die:entry.system.dieType,action:entry.system.action});
        }
    }
    return {options,group:{
        number:active,name:groupName[key],die:typicalDie[key],showDivider:active>1,
        nameField:"system.groupName."+key,dieField:"system.typicalDie."+key,forms,minions
    }};
}
