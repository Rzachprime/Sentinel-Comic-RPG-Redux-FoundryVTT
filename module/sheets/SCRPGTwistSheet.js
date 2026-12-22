import { TWIST_CATEGORIES, TWIST_SEVERITIES, writeTwistDrag } from "../twists.js";

const { HandlebarsApplicationMixin } = foundry.applications.api;

export class SCRPGTwistSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
    static DEFAULT_OPTIONS = {
        classes: ["scrpg-twist", "actor"],
        position: { width: 560, height: 530 },
        window: {resizable: true},
        form: { submitOnChange: true, closeOnSubmit: false }
    };

    static PARTS = {
        body: { template: "systems/scrpg/templates/sheets/twist-sheet.hbs", scrollable: [""] }
    };

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const actor = this.actor;
        const source = actor.flags.scrpg;
        return {
            ...context, actor, twist: actor.system, editable: this.isEditable,
            examplePage: source?.example ? source.page : null,
            categories: TWIST_CATEGORIES, severities: TWIST_SEVERITIES, canDrag: this.canDragTwist
        };
    }

    get canDragTwist() {
        return this.actor.visible !== false && !this.actor.isToken;
    }

    _attachPartListeners(partId, element, options) {
        super._attachPartListeners(partId, element, options);
        element.querySelector("[data-scrpg-twist-drag]")?.addEventListener("dragstart", event => {
            if (!this.canDragTwist || !writeTwistDrag(event, this.actor)) event.preventDefault();
        });
    }
}
