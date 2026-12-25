// one row in place of all others, tall enough that the table doesn't collapse
export function TableMessage({ text }: { text: string }) {
  return (
    <tr className="block">
      <td className="block py-16 text-center text-soft">{text}</td>
    </tr>
  )
}
