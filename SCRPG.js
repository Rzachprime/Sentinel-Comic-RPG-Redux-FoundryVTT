import {registerArtworkSharing} from "./module/artwork-sharing.js";
import {registerSystemSettings} from "./module/preferences.js";
import {registerActorTitleFit} from "./module/actor-title-fit.js";
import {registerTemplateHelpers} from "./module/template-helpers.js";
import { registerSceneCombatTracker } from "./module/scene-combat-tracker.js";
import { registerActorCreationDialog } from "./module/actor-create.js";
import {styleComicChatMessage} from "./module/chat-message-shell.js";
import {bindHeroOutChat} from "./module/hero-out.js";
import {registerEnvironmentSceneSetup} from "./module/environment-scene-setup.js";
import { SCRPGTwistSheet } from "./module/sheets/SCRPGTwistSheet.js";
import { registerTwistLogs } from "./module/twist-logs.js";
import { SCRPGPlanningSheet } from "./module/sheets/SCRPGPlanningSheet.js";
import { bindHeroCreationDiceCard } from "./module/sheets/SCRPGHeroCreationWizard.js";
import {registerChatQuickDice} from "./module/chat-quick-dice.js";
import { registerCombatCards } from "./module/combat-cards.js";
import { registerCampaignJournal } from "./module/sheets/SCRPGCampaignJournalSheet.js";
import { registerTokenArtEditor } from "./module/token-art-editor.js";
import { registerDataModels } from "./module/data/models.js";
import { registerActorAutoSort } from "./module/actor-auto-sort.js";
import { registerCreditsMenu } from "./module/credits.js";
import { registerCompendiumBrowser } from "./module/compendium-browser.js";
import { registerCompendiumContentInstaller, openCompendiumContentInstaller } from "./module/compendium-content-installer.js";
import { SCRPG } from "./module/config.js";
import SCRPGItemSheet from "./module/sheets/SCRPGItemSheet.js";
import { SCRPGVillainSheet, SCRPGLieutenantSheet, SCRPGMinionSheet, SCRPGSidekickSheet, SCRPGSummonSheet, SCRPGMinionGroupSheet } from "./module/sheets/SCRPGNPCSheets.js";
import { SCRPGSummonsRosterSheet } from "./module/sheets/SCRPGSummonsRosterSheet.js";
import {SCRPGCharacterSheet as SCRPGHeroSheet} from "./module/sheets/SCRPGHeroSheet.js";

const templateRoot="systems/scrpg/templates/";
const panelNames="item-creation-record heroinfo book-hero-info hero-issue-points hero-rich-text principles issuescollections powerquality book-roll-grid book-die-picker hero-status-dice hero-status-current hero-health-range abilities auxiliary auxiliarypowers abilitiestable formmodularcommon abilitiesmodeformcommon environment environmenttwist minions mod npc-abilities encounter-roster planning-difficulty scene-tracker-splash scene-initiative npc-portrait npc-product-overview npc-product-name npc-product-pages npc-compact-combat npc-current-die summon-creation-chart hero-summons book-companion-masthead book-hero-summons book-hero-minions hero-sidekicks hero-combat-page hero-divided-vitals hero-divided-combat";
const preloads=panelNames.split(" ").map(name=>templateRoot+"partials/"+name+".hbs");
preloads.push(templateRoot+"chat/partials/modDisplay.hbs");

Hooks.once("init", function () {
    registerTokenArtEditor();
    registerArtworkSharing();
    registerActorTitleFit();
    registerTwistLogs();
    registerEnvironmentSceneSetup();

    CONFIG.SCRPG = SCRPG;
    registerDataModels();
    registerActorCreationDialog();
    registerSceneCombatTracker();

    // Ordering matters for the two historically shared Villain layouts.
    const {Actor,Item}=foundry.documents;
    const {DocumentSheetConfig}=foundry.applications.apps;
    DocumentSheetConfig.registerSheet(Item,"SCRPG",SCRPGItemSheet,{makeDefault:true});
    const actorSheets=[
        [SCRPGHeroSheet,["hero","villain","minion"]],
        [SCRPGVillainSheet,["villain"],"SCRPG Villain"],
        [SCRPGLieutenantSheet,["lieutenant"],"SCRPG Lieutenant"],
        [SCRPGSidekickSheet,["sidekick"],"SCRPG Sidekick"],
        [SCRPGMinionSheet,["singleMinion"],"SCRPG Individual Minion"],
        [SCRPGSummonSheet,["summon"],"SCRPG Summon"],
        [SCRPGSummonsRosterSheet,["summonsRoster"],"SCRPG Summons Roster"],
        [SCRPGMinionGroupSheet,["minionGroup"],"SCRPG Minion Group"],
        [SCRPGTwistSheet,["twist"],"SCRPG Twist"],
        [SCRPGPlanningSheet,["challenge","adventure","environment","scene"],"SCRPG Adventure Planning"]
    ];
    for (const [Sheet,types,label] of actorSheets) {
        DocumentSheetConfig.registerSheet(Actor,"SCRPG",Sheet,{types,makeDefault:true,...(label ? {label} : {})});
    }

    registerSystemSettings(game.settings);
    registerCreditsMenu();
    registerCompendiumContentInstaller();
    registerCompendiumBrowser({openContentInstaller: openCompendiumContentInstaller});
    registerCampaignJournal();
    registerCombatCards();
    registerChatQuickDice();
    Hooks.on("renderChatMessageHTML",bindHeroCreationDiceCard);
    Hooks.on("renderChatMessageHTML",bindHeroOutChat);
    Hooks.on("renderChatMessageHTML",(message,html)=>styleComicChatMessage(message,html));
    registerActorAutoSort({ hooks: Hooks, world: game, Folder: foundry.documents.Folder.implementation });

    void foundry.applications.handlebars.loadTemplates(preloads).catch(error => console.error("SCRPG | Template preload failed", error));
});

registerTemplateHelpers(Handlebars,()=>game);
