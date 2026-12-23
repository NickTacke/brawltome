type NodeSteps = {
  removeChild: (this: Node, child: Node) => Node
  insertBefore: (this: Node, node: Node, reference: Node | null) => Node
}

function isReplacedText(parent: Node, node: Node | null): boolean {
  return node?.nodeType === Node.TEXT_NODE && node.parentNode !== parent
}

// a browser that translates the page replaces its texts behind react's back. react then can't find a text it wants to
// remove, or to put something in front of, and that error takes the whole page down. skipping the step leaves at most
// an old text on the page
export function surviveTranslatedTexts(prototype: NodeSteps): void {
  const { removeChild, insertBefore } = prototype

  prototype.removeChild = function removeChildIfPresent(child) {
    return isReplacedText(this, child) ? child : removeChild.call(this, child)
  }

  prototype.insertBefore = function insertBeforeIfPresent(node, reference) {
    return insertBefore.call(this, node, isReplacedText(this, reference) ? null : reference)
  }
}
