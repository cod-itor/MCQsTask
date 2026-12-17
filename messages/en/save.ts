/** Reasons the server gives for refusing to save a file (shown in the editors). */
export const save = {
  "save.notList": "This file's content isn't a list of items, so it can't be saved.",
  "save.itemInvalid": "{item} {n}: missing or invalid {field}.",
  "save.noun.mcq": "Question",
  "save.noun.reading": "Passage",
  "save.noun.listening": "Word",
  "save.noun.item": "Item",
  "save.field.q": "question text",
  "save.field.opts": "options",
  "save.field.answer": "correct answer",
  "save.field.content": "passage text",
  "save.field.questions": "questions",
  "save.field.other": "content",
  "save.nameRequired": "Name is required.",
  "save.nameTooLong": "Name is too long (200 characters at most).",
} satisfies Record<string, string>
