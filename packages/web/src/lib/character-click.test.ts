import { describe, expect, it, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { CastCharacter, CastIndex } from "@inscriva/indexer";
import { characterClickExtension } from "./character-click.js";

const maraCharacter: CastCharacter = {
  id: "mara",
  name: "Mara",
  aliases: ["Mara Voss"],
  biblePath: "00 Canon/Character Bible/Mara.md",
  bibleExcerpt: "Captain.",
  appearances: [],
  mentions: [],
  dialogue: [],
};

function castIndexForMara(): CastIndex {
  return {
    characters: [maraCharacter],
    lookup(term: string) {
      return term === "Mara" ? maraCharacter : undefined;
    },
    charactersInChapter: () => [],
  };
}

function viewWithDoc(
  doc: string,
  index: CastIndex | null,
  onCharacterClick: (name: string) => void,
) {
  const parent = document.createElement("div");
  document.body.appendChild(parent);
  const state = EditorState.create({
    doc,
    extensions: [characterClickExtension(index, onCharacterClick)],
  });
  const view = new EditorView({ state, parent });
  return { view, parent };
}

function clickAtDocPos(view: EditorView, pos: number) {
  vi.spyOn(view, "posAtCoords").mockReturnValue(pos);
  view.contentDOM.dispatchEvent(
    new MouseEvent("click", { bubbles: true, clientX: 10, clientY: 10 }),
  );
}

describe("characterClickExtension", () => {
  it("does nothing when the cast index is missing", () => {
    const onCharacterClick = vi.fn();
    const { view, parent } = viewWithDoc("Mara waited.", null, onCharacterClick);
    try {
      clickAtDocPos(view, 2);
      expect(onCharacterClick).not.toHaveBeenCalled();
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("invokes the handler when the clicked word matches the cast index", () => {
    const onCharacterClick = vi.fn();
    const { view, parent } = viewWithDoc(
      "Mara waited.",
      castIndexForMara(),
      onCharacterClick,
    );
    try {
      clickAtDocPos(view, 2);
      expect(onCharacterClick).toHaveBeenCalledOnce();
      expect(onCharacterClick).toHaveBeenCalledWith("Mara");
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("ignores clicks on words that are not in the cast index", () => {
    const onCharacterClick = vi.fn();
    const { view, parent } = viewWithDoc(
      "Rain fell hard.",
      castIndexForMara(),
      onCharacterClick,
    );
    try {
      clickAtDocPos(view, 1);
      expect(onCharacterClick).not.toHaveBeenCalled();
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("ignores clicks that do not land on a word", () => {
    const onCharacterClick = vi.fn();
    const { view, parent } = viewWithDoc(
      "---",
      castIndexForMara(),
      onCharacterClick,
    );
    try {
      clickAtDocPos(view, 1);
      expect(onCharacterClick).not.toHaveBeenCalled();
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("treats hyphenated names as a single lookup term", () => {
    const hyphenCharacter: CastCharacter = {
      ...maraCharacter,
      id: "jean-luc",
      name: "Jean-Luc",
    };
    const index: CastIndex = {
      characters: [hyphenCharacter],
      lookup(term: string) {
        return term === "Jean-Luc" ? hyphenCharacter : undefined;
      },
      charactersInChapter: () => [],
    };
    const onCharacterClick = vi.fn();
    const { view, parent } = viewWithDoc(
      "Jean-Luc arrived.",
      index,
      onCharacterClick,
    );
    try {
      clickAtDocPos(view, 4);
      expect(onCharacterClick).toHaveBeenCalledWith("Jean-Luc");
    } finally {
      view.destroy();
      parent.remove();
    }
  });

  it("does not call back when the editor cannot map the click to a document position", () => {
    const onCharacterClick = vi.fn();
    const { view, parent } = viewWithDoc(
      "Mara waited.",
      castIndexForMara(),
      onCharacterClick,
    );
    try {
      vi.spyOn(view, "posAtCoords").mockReturnValue(null);
      view.contentDOM.dispatchEvent(
        new MouseEvent("click", { bubbles: true, clientX: 0, clientY: 0 }),
      );
      expect(onCharacterClick).not.toHaveBeenCalled();
    } finally {
      view.destroy();
      parent.remove();
    }
  });
});