import checklistArt from '../../assets/project-templates/checklist.jpg'
import kanbanArt from '../../assets/project-templates/kanban.jpg'
import scrumArt from '../../assets/project-templates/scrum.jpg'

export const systemTemplateDetails = new Map([
  [
    '46a00000-0000-4000-8000-000000000001',
    {
      imageSrc: kanbanArt,
      description:
        'Start with an empty board for work that flows continuously, without sprints.',
    },
  ],
  [
    '46a00000-0000-4000-8000-000000000002',
    {
      imageSrc: scrumArt,
      description:
        'Prioritize work in a backlog and plan it into sprints you create.',
    },
  ],
  [
    '46a00000-0000-4000-8000-000000000003',
    {
      imageSrc: checklistArt,
      description:
        'Start with a sample task and subtasks for work that follows a checklist.',
    },
  ],
])
