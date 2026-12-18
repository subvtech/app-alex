<template>
  <div
    class="submission pa-3 rounded-lg min-w-64 border-1 border-gray-200 clickable"
    :class="[colorsAndSizes.background, remake]"
    @click="openDialog"
  >
    <v-icon
      v-if="!hasPrepend && icons.prependIcon"
      :icon="icons.prependIcon"
      :class="colorsAndSizes.title"
      :size="24"
    />
    <slot name="prependIcon" />
    <div class="w-100">
      <h5 class="text-body-4" :class="colorsAndSizes.title">
        {{ text.title }}
      </h5>
      <p :class="[colorsAndSizes.subtitle, colorsAndSizes.subtitleSize]">{{ text.subtitle }}</p>
    </div>
    <slot name="appendIcon" />
    <v-icon
      v-if="!hasAppend && icons.appendIcon"
      :icon="icons.appendIcon"
      :class="colorsAndSizes.subtitle"
      :size="24"
    />
  </div>
  <alex-learningplan-task-submission-create
    ref="dialog"
    :title="taskTitle"
    :deadline="taskDeadline"
    :restrictions="restrictions"
    :task-member-id="taskMemberId"
    :learning-plan-id="learningPlanId"
    :task-id="taskId"
    :last-submission="content"
    :task-status="taskStatus"
    :read-only="readOnly"
    :doc-name="shouldBeCollaborative"
    :member-type="type"
    :group="group"
    :student="student"
    :studentClass="class"
    :allow-trail-contribution="allowTrailContribution"
    :contribution-trail-id="contributionTrailId"
    @update-task-status="(status) => $emit('update-task-status', status)"
    @update-submission="() => $emit('update-submission')"
  />
  <alex-custom-confirm-dialog
    v-model="openConfirmDialog"
    title="Tipo de avaliação não definido!"
    subtitle="Deseja associar um tipo de avaliação apenas para esta entrega ou para a tarefa inteira?"
    submit-button-text="Associar nesta entrega"
    cancel-button-text="
      Associar na tarefa
    "
    :image="{ src: '/svg/exclusionImage.svg', width: 120, height: 100 }"
    @submit="onAssociateOnSubmission"
    @cancel="setTaskEvaluationGroup"
  />
  <alex-evaluation-select-group-dialog
    v-model="openSubmissionEvaluationDialog"
    title="Tipo de avaliação da entrega"
    question="Como deseja avaliar esta entrega?"
    :loading="associatingSubmissionGroup"
    :group-id="submissionEvaluationGroup?.id"
    :group-type="submissionEvaluationGroup?.type || 'standard'"
    :criteria-weights="submissionCriteriaWeights"
    @submit="onAssociateSubmissionEvaluationGroup"
  />
</template>

<script setup lang="ts">
import type { Student } from '../drawer/Student.vue';

interface Submission {
  mark?: number | null;
  maxMark?: number | null;
  taskTitle?: string;
  taskId?: number;
  learningPlanId?: number;
  taskDeadline?: string;
  restrictions?: string[];
  content?: TaskSubmissionSimple;
  taskMemberId: number;
  taskStatus: TaskMemberStatus;
  docName?: string;
  group?: LearningPlanGroupSimple;
  student?: Student;
  class?: string;
  allowTrailContribution?: boolean;
  contributionTrailId?: number;
}
interface StudentSubimission {
  status: 'not_started' | 'started' | 'in_review' | 'reviewed' | 'denied';
  type: 'student';
}
interface ProfessorSubimission {
  status: 'in_review' | 'reviewed' | 'denied';
  type: 'professor';
}
type SubimissionProps = Submission & (StudentSubimission | ProfessorSubimission);

const props = withDefaults(defineProps<SubimissionProps>(), {
  clickable: false,
  mark: 0,
  maxMark: 0,
  taskTitle: undefined,
  taskId: 0,
  learningPlanId: 0,
  taskDeadline: undefined,
  restrictions: undefined,
  content: undefined,
  docName: undefined,
  group: undefined,
  student: undefined,
  class: undefined,
  allowTrailContribution: false,
  contributionTrailId: undefined,
});
type Emits = {
  'update-task-status': [status: TaskMemberStatus];
  'update-submission': [];
};
defineEmits<Emits>();
const user = useStrapiUser();
const taskId = toRef(props, 'taskId');
const learningPlanId = toRef(props, 'learningPlanId');
const submission = toRef(props, 'content');
const submissionId = computed(() => {
  const rawId = submission.value?.id ?? (submission.value as unknown as { data?: { id?: unknown } })?.data?.id;
  return parseValidStrapiId(rawId, 'task/submission/index.submissionId') ?? undefined;
});

const openConfirmDialog = ref(false);
const openSubmissionEvaluationDialog = ref(false);

const isTeacher = computed(() => props.type === 'professor');

const {
  getTaskEvaluatonData,
  getTaskSubmissionEvaluation,
  getSubmissionEvaluationGroup,
  createSubmissionEvaluationMutation,
  submissionEvaluationGroupMutation,
} = useTaskEvaluation(learningPlanId, taskId, user, submissionId);

const { data: taskEvaluationData } = getTaskEvaluatonData();
const { data: taskSubmissionData } = getTaskSubmissionEvaluation();
const { data: submissionEvaluationData } = getSubmissionEvaluationGroup(isTeacher);
const { mutateAsync: createTaskSubmissionEvaluation } = createSubmissionEvaluationMutation();
const { mutateAsync: associateSubmissionEvaluationGroup, isPending: associatingSubmissionGroup } =
  submissionEvaluationGroupMutation(openSubmissionEvaluationDialog);

/* A rubrica da entrega tem prioridade sobre a rubrica definida na tarefa. */
const submissionEvaluationGroup = computed(() => submissionEvaluationData.value?.evaluation_group);

const effectiveEvaluationGroup = computed(
  () => submissionEvaluationGroup.value || taskEvaluationData.value?.evaluation_group,
);

const submissionCriteriaWeights = computed(() => {
  return (submissionEvaluationData.value?.task_evaluation_criterias || []).reduce((criterias, currentCrit) => {
    return { ...criterias, [currentCrit.criteria.id]: currentCrit.weight };
  }, {});
});

const { t } = useI18n();
const slots = useSlots();
const hasPrepend = computed(() => !!slots.prependIcon);
const hasAppend = computed(() => !!slots.appendIcon);
const dialog = ref();
const formattedMark = computed(() => {
  if (!props.mark) {
    return '';
  }
  if (props.maxMark) {
    return `${props.mark}/${props.maxMark}`;
  }
  return `${props.mark}`;
});

const shouldBeCollaborative = computed(() => {
  if (['to_do', 'in_progress'].includes(props.taskStatus) && props.type === 'student') {
    return props.docName;
  }
  return '';
});

const defaultChip = computed(
  () =>
    ['not_started', 'started'].includes(props.status) || (props.status === 'in_review' && props.type === 'professor'),
);

const readOnly = computed(() => ['in_review', 'done'].includes(props.status) || props.type === 'professor');

const remake = computed(() => props.status === 'denied' && props.type === 'student');
const colorsAndSizes = computed(() => {
  let subtitle = 'text-gray-500';
  let subtitleSize = 'text-body-5';
  let background = 'bg-white';
  let title = 'text-secondary-0';
  if (defaultChip.value) {
    background = 'bg-gray-blue';
    subtitle = 'text-gray-500';
  } else if (remake.value) {
    title = 'text-error-0';
  } else if (props.status === 'denied') {
    title = 'text-error-0';
    subtitle = 'text-gray-500';
  } else if (props.status === 'in_review') {
    title = 'text-warning-0';
  } else if (props.status === 'reviewed') {
    title = 'text-success-0';
    subtitle = 'text-gray-600';
    subtitleSize = 'text-h5';
  }
  return {
    title,
    subtitle,
    background,
    subtitleSize,
  };
});
const icons = computed(() => {
  if (props.status === 'in_review' && props.type === 'student') {
    return { prependIcon: 'mdi-text-box-outline' };
  } else if (props.status === 'denied') {
    return { prependIcon: 'mdi-alert-circle-outline' };
  } else if (props.status === 'reviewed') {
    return { prependIcon: 'mdi-check' };
  }
  return {
    appendIcon: 'mdi-text-box-outline',
  };
});

const text = computed(() => {
  if (props.status === 'not_started') {
    return {
      title: t('components.courses.tasks.submission.no_started'),
      subtitle: t('components.courses.tasks.submission.click_to_start'),
    };
  }
  if (props.status === 'started') {
    return {
      title: t('components.courses.tasks.submission.started'),
      subtitle: t('components.courses.tasks.submission.click_to_continue'),
    };
  }
  if (props.status === 'in_review' && props.type === 'student') {
    return {
      title: t('components.courses.tasks.submission.in_review'),
      subtitle: t('components.courses.tasks.submission.sent_task'),
    };
  }
  if (props.status === 'denied' && props.type === 'professor') {
    return {
      title: t('components.courses.tasks.submission.denied'),
      subtitle: formattedMark.value,
    };
  }
  if (props.status === 'denied' && props.type === 'student') {
    return {
      title: t('components.courses.tasks.submission.denied'),
      subtitle: t('components.courses.tasks.submission.click_to_remake'),
    };
  }
  if (props.status === 'reviewed') {
    return {
      title: t('components.courses.tasks.submission.reviewed'),
      subtitle: formattedMark.value,
    };
  }

  return {
    title: t('components.courses.tasks.submission.done'),
    subtitle: t('components.courses.tasks.submission.click_to_review'),
  };
});

const setTaskEvaluationGroup = async () => {
  await navigateTo({ path: `/courses/${learningPlanId.value}/tasks`, query: { taskId: taskId.value } });
};

const onAssociateOnSubmission = () => {
  openConfirmDialog.value = false;
  openSubmissionEvaluationDialog.value = true;
};

const onAssociateSubmissionEvaluationGroup = async ({ groupId, evaluationCriterias }) => {
  await associateSubmissionEvaluationGroup({ groupId, evaluationCriterias });

  dialog.value.openDialog();
};

const openDialog = async () => {
  if (props.status === 'in_review' && !taskSubmissionData.value && !effectiveEvaluationGroup.value) {
    openConfirmDialog.value = true;
    return;
  } else if (!taskSubmissionData.value && props.status === 'in_review')
    await createTaskSubmissionEvaluation({ groupId: effectiveEvaluationGroup.value?.id });

  dialog.value.openDialog();
};
</script>

<style scoped>
.clickable {
  cursor: pointer;
}
.clickable:hover {
  background-color: rgb(var(--v-theme-gray-100)) !important;
}
.clickable:active {
  background-color: rgb(var(--v-theme-gray-200)) !important;
}
.border-1 {
  border: 1px solid rgb(var(--v-border-color));
}
.submission {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
