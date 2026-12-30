import type { LinkQuestion } from './desktop-link-model'
import { LinkQuestionPanel } from './LinkQuestionPanel'
import { LinkResultPanel } from './LinkResultPanel'
import type { LinkAnswerPorts } from './use-link-answer'
import { useLinkAnswer } from './use-link-answer'

// the question, and in its place what came of it
export function AnswerLink({ question, ports }: { question: LinkQuestion; ports: LinkAnswerPorts }) {
  const { result, isSending, hasFailed, approve, deny } = useLinkAnswer(ports)

  return (
    <div aria-live="polite">
      {result ? (
        <LinkResultPanel result={result} />
      ) : (
        <LinkQuestionPanel
          question={question}
          isSending={isSending}
          hasFailed={hasFailed}
          onApprove={() => void approve()}
          onCancel={() => void deny()}
        />
      )}
    </div>
  )
}
