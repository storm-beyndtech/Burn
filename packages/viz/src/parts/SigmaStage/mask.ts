/**
 * BW-06-29: which items a filter leaves out, as a texture the shaders look an item up in by its
 * slot. sigma goes on holding every item as it was, so a filter writes a byte an item and draws
 * once, however many it hides. A hidden item draws nothing and can't be picked.
 */
export interface Mask {
  /** A byte a slot, by slot: 0 shows its item, HIDDEN hides it. In force at the next draw. */
  set(bytes: Uint8Array): void;
  /** For the layer: declares the texture and `bool hiddenAt(float slot)`. */
  glsl: string;
  /** For the layer: keeps the texture for one WebGL context, and binds it before each draw. */
  lifecycle: (context: { gl: WebGL2RenderingContext }) => { beforeRender(): void; kill(): void };
}

export const HIDDEN = 255;
/** The texture's width: a multiple of 4, as WebGL's row alignment wants. */
const WIDTH = 1024;

/** `name` tells one mask's texture from another's in the shaders. */
export function createMask(name: string): Mask {
  let texels = new Uint8Array(WIDTH);
  let version = 0;
  return {
    set(bytes) {
      texels = new Uint8Array(Math.max(1, Math.ceil(bytes.length / WIDTH)) * WIDTH);
      texels.set(bytes);
      version += 1;
    },
    glsl: `
uniform sampler2D ${name};
bool hiddenAt(float slot) {
  int at = int(slot + 0.5);
  return texelFetch(${name}, ivec2(at % ${WIDTH}, at / ${WIDTH}), 0).r > 0.5;
}
`,
    lifecycle: ({ gl }) => {
      const texture = gl.createTexture();
      let uploaded = -1;
      return {
        // sigma sets no uniform for a layer's sampler, which leaves it at texture unit 0. sigma
        // keeps its own flat textures on units 1 to 7; on 0 it only uploads, and holds the label
        // atlas, a texture array, which is another binding.
        beforeRender() {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          if (uploaded === version) return;
          uploaded = version;
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.R8,
            WIDTH,
            texels.length / WIDTH,
            0,
            gl.RED,
            gl.UNSIGNED_BYTE,
            texels,
          );
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        },
        kill: () => gl.deleteTexture(texture),
      };
    },
  };
}

/**
 * The slots of one kind of item, nodes or edges, and which of them the scene shows. An item keeps
 * its slot for the view's life, whether or not it's drawn.
 */
export class Slots {
  private readonly ids: string[] = [];
  private readonly slots = new Map<string, number>();
  private bytes = new Uint8Array(0);

  /** The item's slot, given now if it has none. */
  of(id: string) {
    let slot = this.slots.get(id);
    if (slot === undefined) {
      slot = this.ids.push(id) - 1;
      this.slots.set(id, slot);
    }
    return slot;
  }
  /** Shows `items`, and hides every other item. Returns the mask's bytes. */
  show(items: readonly { id: string }[]) {
    const bytes = new Uint8Array(this.ids.length).fill(HIDDEN);
    for (const { id } of items) bytes[this.slots.get(id) as number] = 0;
    this.bytes = bytes;
    return bytes;
  }
  /** The last scene has the item. */
  shows(id: string) {
    const slot = this.slots.get(id);
    return slot !== undefined && this.bytes[slot] === 0;
  }
}
