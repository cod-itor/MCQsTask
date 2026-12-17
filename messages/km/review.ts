import type { review as en } from "../en/review"

export const review: Record<keyof typeof en, string> = {
  "review.title": "រំលឹកកំហុស",
  "review.navLabel": "រំលឹកកំហុស",
  "review.dueAria": "{count} សំណួរត្រូវរំលឹក",
  "review.start": "រំលឹក {count} សំណួរដែលដល់ពេល",
  "review.counter": "{current} / {total}",
  "review.options": "ជម្រើសចម្លើយ",
  "review.correct": "ត្រឹមត្រូវ!",
  "review.correctHint": "អ្នកនឹងឃើញសំណួរនេះម្ដងទៀតនៅពេលក្រោយ បន្ទាប់ពីរយៈពេលវែងជាងមុន។",
  "review.incorrect": "មិនទាន់ត្រូវទេ",
  "review.incorrectHint": "សំណួរនេះនឹងត្រឡប់មកវិញឆាប់ៗ។",
  "review.endSession": "បញ្ចប់វគ្គ",
  "review.finish": "បញ្ចប់",
  "review.gradeFailed": "មិនអាចរក្សាទុកចម្លើយនេះបានទេ។ សូមពិនិត្យការតភ្ជាប់របស់អ្នក។",
  "review.done.title": "រំលឹករួចរាល់",
  "review.done.body": "អ្នកឆ្លើយត្រូវ {correct} ក្នុងចំណោម {total}។",
  "review.done.more": "ពិនិត្យរកសំណួរបន្ថែម",
  "review.empty.title": "គ្មានអ្វីត្រូវរំលឹកទេ",
  "review.empty.body": "សំណួរដែលអ្នកឆ្លើយខុសក្នុងការហាត់ ឬការប្រឡង នឹងបង្ហាញនៅទីនេះ នៅពេលដល់ពេលរំលឹក។",
  "review.empty.practice": "ទៅហាត់",
}
