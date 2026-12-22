// Stable selectors are the contract between Classic templates and their controller.
const editorActions={
    click:[
        [".item-create","_onItemCreate"],[".item-delete","_onItemDelete"],[".item-edit","_onItemEdit"],
        [".item-manage","_onManageItem"],[".add-ability","_onAddAbility"],[".roll-item","_onRollItem"],
        [".set-power","_onSetPower"],[".set-quality","_onSetQuality"],[".set-villain-status","_onSetVillainStatus"],
        [".make-roll","_onMakeRoll"],[".roll-power","_onRollPower"],[".roll-quality","_onRollQuality"],
        [".roll-status","_onRollStatus"],[".hero-damage-toggle","_onHeroDamageMode"],
        ...["green1","green2","yellow1","yellow2","red1","main"].map(key=>[".show-"+key,"_onShow"+key[0].toUpperCase()+key.slice(1)]),
        [".set-mode","_onSetMode"],[".set-modular","_onSetModular"],[".set-powerless","_onSetPowerless"],
        [".set-formchanger","_onSetFormChanger"],[".set-divided","_onSetDivided"],
        [".set-powered","_onSetPowered"],[".set-civilian","_onSetCivilian"],
        [".create-twist","_onCreateTwist"],[".roll-minion","_onRollMinion"],
        [".downgrade-minion","_onDowngradeMinion"],[".upgrade-minion","_onUpgradeMinion"],
        [".create-mod","_onCreateMod"],[".mod-select","_onModSelect"],
        [".set-scene","_onSetScene"],[".scene-tracker-setting","_onSceneTrackerSetting"],
        [".scene-options","_onSceneOptions"],[".display-scene","_onDisplayScene"],
        [".delete-all","_onDeleteAll"],[".delete-all-minions","_onDeleteAllMinions"],
        [".increase-health","_onIncreaseHealth"],[".decrease-health","_onDecreaseHealth"],
        [".roll-all-minions","_onRollAllMinions"]
    ],
    change:[[".inline-edit","_onItemEditInline"],[".max-update","_onMaxUpdate"],
        [".health-update","_onHealthUpdate"],[".change-mode","_onChangeMode"],[".update-scene","_onUpdateScene"]]
};
export function bindCharacterEditorActions(sheet,listen) {
    for (const [event,entries] of Object.entries(editorActions)) {
        for (const [selector,handler] of entries) listen(event,selector,sheet[handler].bind(sheet));
    }
    if (!sheet.constructor.TABS?.primary) {
        listen("focusout",".status-die-update",sheet._onStatusDieUpdate.bind(sheet));
        listen("focusout",".scene-update",sheet._onSceneUpdate.bind(sheet));
    }
}
