import { ref, type Ref } from 'vue';

export interface AiTrailStage {
  id: string;
  title: string;
  objective: string;
  activity: string;
  resources: string;
  durationMinutes: number;
}

export interface AiTrailMessage {
  id: string;
  role: 'teacher' | 'assistant';
  content: string;
}

export interface AiTrailReference {
  id: string;
  name: string;
  size: number;
  type: string;
  content?: string;
}

export interface AiTrailDraft {
  id: string;
  userId: number;
  planId: number;
  providerId: number | null;
  title: string;
  description: string;
  objective: string;
  audience: string;
  stages: AiTrailStage[];
  messages: AiTrailMessage[];
  references: AiTrailReference[];
  revisionNotes: string[];
  generated: boolean;
  status: 'draft' | 'published';
}

const trailStates = new Map<number, Ref<AiTrailDraft[]>>();
let nextDraftId = 1;
let nextItemId = 1;

const getTrailState = (userId: number) => {
  let drafts = trailStates.get(userId);

  if (!drafts) {
    drafts = ref([]);
    trailStates.set(userId, drafts);
  }

  return drafts;
};

export const useAiTrailMocks = (userId: number) => {
  const drafts = getTrailState(userId);

  const getDraft = (id: string) => drafts.value.find((draft) => draft.id === id);

  const createDraft = (planId: number, providerId: number | null) => {
    const draft: AiTrailDraft = {
      id: `ai-trail-${userId}-${planId}-${nextDraftId++}`,
      userId,
      planId,
      providerId,
      title: '',
      description: '',
      objective: '',
      audience: '',
      stages: [],
      messages: [],
      references: [],
      revisionNotes: [],
      generated: false,
      status: 'draft',
    };

    drafts.value.push(draft);
    return draft;
  };

  const addReference = (draftId: string, file: Pick<File, 'name' | 'size' | 'type'> & { content?: string }) => {
    const draft = getDraft(draftId);
    if (!draft) return;

    draft.references.push({
      id: `reference-${nextItemId++}`,
      name: file.name,
      size: file.size,
      type: file.type,
      content: file.content,
    });
  };

  const removeReference = (draftId: string, referenceId: string) => {
    const draft = getDraft(draftId);
    if (!draft) return;

    draft.references = draft.references.filter((reference) => reference.id !== referenceId);
  };

  const addMessage = (draftId: string, role: AiTrailMessage['role'], content: string) => {
    const draft = getDraft(draftId);
    if (!draft) return;

    draft.messages.push({ id: `message-${nextItemId++}`, role, content });
  };

  const addStage = (draftId: string, stage: Omit<AiTrailStage, 'id'>) => {
    const draft = getDraft(draftId);
    if (!draft) return;

    draft.stages.push({ ...stage, id: `stage-${nextItemId++}` });
  };

  const publishDraft = (draftId: string) => {
    const draft = getDraft(draftId);
    if (!draft || !draft.generated || !draft.title.trim() || !draft.stages.length) return false;

    draft.status = 'published';
    return true;
  };

  return {
    drafts,
    getDraft,
    createDraft,
    addReference,
    removeReference,
    addMessage,
    addStage,
    publishDraft,
  };
};
