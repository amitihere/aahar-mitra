import { t, LangCode } from "@/i18n";
import type { UserProfile } from "@/lib/profileStore";
import type { IntentResult } from "@/lib/intentService";
import type { ConversationState } from "@/lib/conversationState";
import type { DietResponse } from "@/lib/dietEngine";
import { isHealthRecordsEnabled } from "../featureFlag";
import {
  buildHealthRecordQueryAnswer,
  HealthRecordIntentName,
  resolveDecisionProvenance,
} from "../domain/grounding";

const HR_INTENTS = new Set<string>([
  "report_summary",
  "report_lab_query",
  "report_upload",
  "report_last_date",
]);

/**
 * [health-records] Handle report-related voice/text intents inside runDietPipeline.
 */
export function handleHealthRecordPipelineIntent(
  intent: IntentResult,
  query: string,
  profile: UserProfile | null,
  replyLang: LangCode,
  convState: ConversationState,
  makeNextState: (patch: Partial<ConversationState>) => ConversationState,
  now = new Date()
): (DietResponse & { navigateToRecords?: boolean }) | null {
  if (!isHealthRecordsEnabled() || !HR_INTENTS.has(intent.intent)) {
    return null;
  }

  const ans = buildHealthRecordQueryAnswer(
    intent.intent as HealthRecordIntentName,
    query,
    profile,
    replyLang,
    now.getTime()
  );

  if (ans.navigateToRecords) {
    return {
      kind: "chat",
      intent,
      replyLang,
      foodName: "",
      spokenText: ans.spokenText,
      romanizedText: ans.romanizedText,
      navigateToRecords: true,
      updatedState: makeNextState({}),
    };
  }

  const labelTitle =
    replyLang === "te" ? "ఆరోగ్య రిపోర్ట్ సారాంశం" : "Health Report Summary";

  return {
    kind: ans.isCritical ? "escalation" : "verdict",
    intent,
    replyLang,
    foodName: labelTitle,
    result: {
      verdict: ans.isCritical ? "avoid" : "safe",
      reason: ans.spokenText,
      portion: "",
      alternatives: [],
      allergyAlert: false,
      safetyEscalation: Boolean(ans.isCritical),
      unknownFood: false,
      sourceDocId: ans.sourceDocId,
      noConfirmedReport: !ans.sourceDocId,
      rulesNotice: t(replyLang, "prototypeRulesNotice"),
    },
    spokenText: ans.spokenText,
    romanizedText: ans.romanizedText,
    updatedState: ans.isCritical ? convState : makeNextState({}),
  };
}

/**
 * [health-records] Enrich any DietResponse (food verdict, meal plan, quantity, pairing)
 * with report provenance citation or a once-per-session general-advice notice.
 */
export function attachReportGroundingToResponse(
  response: DietResponse,
  profile: UserProfile | null,
  convStateBefore: ConversationState
): DietResponse {
  if (!isHealthRecordsEnabled()) return response;
  if (
    response.kind === "chat" ||
    response.kind === "clarify" ||
    response.kind === "confirm" ||
    response.kind === "language_switch" ||
    response.kind === "meal_clarify"
  ) {
    return response;
  }

  const prov = resolveDecisionProvenance(profile, response.replyLang);

  // If confirmed report exists, ensure citation is attached on result & meal_plan spoken text
  if (prov.hasConfirmedReport && prov.provenance) {
    if (response.kind === "meal_plan" && prov.citationText) {
      const alreadyHasCitation = response.spokenText.includes(prov.citationText);
      return {
        ...response,
        sourceDocId: prov.provenance.sourceDocId,
        provenance: prov.provenance,
        spokenText: alreadyHasCitation
          ? response.spokenText
          : `${prov.citationText} ${response.spokenText}`,
      };
    }
    if (response.result) {
      return {
        ...response,
        sourceDocId: prov.provenance.sourceDocId,
        provenance: prov.provenance,
        result: {
          ...response.result,
          sourceDocId: response.result.sourceDocId || prov.provenance.sourceDocId,
          provenance: response.result.provenance || prov.provenance,
        },
      };
    }
    return response;
  }

  // No confirmed report: mention once per session on the first guidance turn
  const isFirstTurn = convStateBefore.recentTurns.length === 0;
  if (isFirstTurn && prov.noReportNotice) {
    const alreadyNoticed = response.spokenText.includes(prov.noReportNotice);
    return {
      ...response,
      noConfirmedReport: true,
      result: response.result
        ? { ...response.result, noConfirmedReport: true }
        : response.result,
      spokenText: alreadyNoticed
        ? response.spokenText
        : `${prov.noReportNotice} ${response.spokenText}`,
    };
  }

  return {
    ...response,
    noConfirmedReport: true,
    result: response.result
      ? { ...response.result, noConfirmedReport: true }
      : response.result,
  };
}
