"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BLOCK_LABELS, DEFAULT_BLOCKS, DEFAULT_TEMPLATE, newBlock, SAMPLE_INVOICE } from "@/lib/defaults";
import { importImage, toBlackWhite } from "@/lib/image";
import { activeTemplate, put, useStore } from "@/lib/store";
import type { Align, Block, BlockType, Template } from "@/lib/types";
import { printInvoice } from "./PrintHost";
import { Receipt } from "./Receipt";
import { Check, NumberInput, toast } from "./ui";

const saveTemplate = (data: Template) =>
  put({ kind: "template", data }).catch(() => toast({ text: "Không lưu được mẫu", bad: true }));

function SortableBlock(props: { block: Block; selected: boolean; onSelect: () => void; children: ReactNode }) {
  const { setNodeRef, attributes, listeners, isDragging, transform, transition } = useSortable({ id: props.block.id });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`block ${props.selected ? "sel" : ""} ${isDragging ? "drag" : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={BLOCK_LABELS[props.block.type]}
      data-type={props.block.type}
      onClick={props.onSelect}
      onFocus={props.onSelect}
    >
      {props.children}
    </div>
  );
}

export function TemplateEditor() {
  const store = useStore();
  const { settings, templates } = store;
  const template = activeTemplate(store);
  const [selId, setSelId] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; blocks: Block[] }[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const selected = template.blocks.find((b) => b.id === selId);

  const setBlocks = (blocks: Block[]) => {
    setUndo((u) => [...u.slice(-49), { id: template.id, blocks: template.blocks }]);
    void saveTemplate({ ...template, blocks });
  };
  const edit = (patch: object) =>
    selected && setBlocks(template.blocks.map((b) => (b.id === selected.id ? ({ ...b, ...patch } as Block) : b)));

  const insert = (b: Block) => {
    const at = template.blocks.findIndex((x) => x.id === selId);
    const next = [...template.blocks];
    next.splice(at < 0 ? next.length : at + 1, 0, b);
    setBlocks(next);
    setSelId(b.id);
  };

  const addImage = async (file: Blob) => {
    try {
      const original = await importImage(file);
      const src = await toBlackWhite(original, "logo", 160);
      insertRef.current({
        id: crypto.randomUUID(),
        type: "image",
        src,
        original,
        width: 50,
        align: "center",
        mode: "logo",
        threshold: 160,
      });
    } catch {
      toast({ text: "Không đọc được ảnh này", bad: true });
    }
  };
  const insertRef = useRef(insert);
  const addRef = useRef(addImage);
  useEffect(() => {
    insertRef.current = insert;
    addRef.current = addImage;
  });

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!file) return;
      e.preventDefault();
      void addRef.current(file);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, []);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = template.blocks.map((b) => b.id);
    setBlocks(arrayMove(template.blocks, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };

  const chooseTemplate = (id: string) => put({ kind: "settings", data: { ...settings, activeTemplateId: id } });

  const lastUndo = undo.at(-1);

  return (
    <div
      className="editor"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
        if (file) void addImage(file);
      }}
    >
      <section className="card">
        <h2>Mẫu in</h2>
        <label className="field">
          <span>Đang dùng</span>
          <select value={template.id} onChange={(e) => chooseTemplate(e.target.value)}>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Tên mẫu</span>
          <input value={template.name} maxLength={80} onChange={(e) => saveTemplate({ ...template, name: e.target.value })} />
        </label>
        <div className="btns">
          <button
            onClick={async () => {
              const id = crypto.randomUUID();
              await saveTemplate({ ...template, id, name: `${template.name} (bản sao)`.slice(0, 80), updatedAt: 0 });
              await chooseTemplate(id);
            }}
          >
            Nhân bản
          </button>
          <button onClick={() => setBlocks(DEFAULT_BLOCKS)}>Về mẫu gốc</button>
          {template.id !== DEFAULT_TEMPLATE.id && (
            <button
              className="danger"
              onClick={async () => {
                if (!confirm(`Xóa mẫu "${template.name}"?`)) return;
                await chooseTemplate(DEFAULT_TEMPLATE.id);
                await saveTemplate({ ...template, deleted: true });
              }}
            >
              Xóa mẫu
            </button>
          )}
        </div>
        <h2>Thêm khối</h2>
        <div className="btns">
          {(Object.keys(BLOCK_LABELS) as BlockType[]).map((t) => (
            <button key={t} onClick={() => (t === "image" ? fileInput.current?.click() : insert(newBlock(t)))}>
              + {BLOCK_LABELS[t]}
            </button>
          ))}
        </div>
        <p className="hint">Ảnh có thể dán bằng Ctrl+V hoặc kéo thả vào trang. Thay đổi được lưu tự động.</p>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void addImage(f);
            e.target.value = "";
          }}
        />
      </section>

      <section className="stage">
        <div className="btns">
          <button className="primary" onClick={() => printInvoice(SAMPLE_INVOICE, template)}>
            In test
          </button>
          <button
            disabled={!lastUndo || lastUndo.id !== template.id}
            onClick={() => {
              if (!lastUndo) return;
              setUndo((u) => u.slice(0, -1));
              void saveTemplate({ ...template, blocks: lastUndo.blocks });
            }}
          >
            Hoàn tác
          </button>
        </div>
        <div className="paper">
          <DndContext id="blocks" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={template.blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
              <Receipt
                invoice={SAMPLE_INVOICE}
                template={template}
                settings={settings}
                wrap={(b, node) => (
                  <SortableBlock block={b} selected={b.id === selId} onSelect={() => setSelId(b.id)}>
                    {node}
                  </SortableBlock>
                )}
              />
            </SortableContext>
          </DndContext>
        </div>
      </section>

      <section className="card">
        {selected ? (
          <>
            <h2>{BLOCK_LABELS[selected.type]}</h2>
            <Properties key={selected.id} block={selected} edit={edit} />
            <button
              className="danger"
              onClick={() => {
                setBlocks(template.blocks.filter((b) => b.id !== selected.id));
                setSelId(null);
              }}
            >
              Xóa khối này
            </button>
          </>
        ) : (
          <p className="hint">Bấm vào một phần trên hóa đơn để chỉnh. Giữ và kéo để đổi vị trí.</p>
        )}
      </section>
    </div>
  );
}

function AlignPicker({ value, onChange }: { value: Align; onChange: (a: Align) => void }) {
  const names: Record<Align, string> = { left: "Trái", center: "Giữa", right: "Phải" };
  return (
    <div className="btns">
      {(Object.keys(names) as Align[]).map((a) => (
        <button key={a} className={value === a ? "on" : ""} aria-pressed={value === a} onClick={() => onChange(a)}>
          {names[a]}
        </button>
      ))}
    </div>
  );
}

function Properties({ block: b, edit }: { block: Block; edit: (patch: object) => void }) {
  const size = (key: string, label: string, value: number) => (
    <NumberInput label={label} value={value} min={5} max={60} onChange={(n) => edit({ [key]: n })} />
  );
  switch (b.type) {
    case "text":
    case "meta":
      return (
        <>
          {b.type === "text" ? (
            <>
              <textarea rows={4} maxLength={2000} value={b.text} onChange={(e) => edit({ text: e.target.value })} aria-label="Nội dung" />
              <p className="hint">Tự điền: {"{ma} {ngay} {gio} {tong}"}</p>
            </>
          ) : (
            <Check label="Hiện mã hóa đơn" checked={b.showCode} onChange={(v) => edit({ showCode: v })} />
          )}
          {size("size", "Cỡ chữ", b.size)}
          <Check label="Đậm" checked={b.bold} onChange={(v) => edit({ bold: v })} />
          <Check label="Nghiêng" checked={b.italic} onChange={(v) => edit({ italic: v })} />
          <AlignPicker value={b.align} onChange={(align) => edit({ align })} />
        </>
      );
    case "items":
      return (
        <>
          {size("size", "Cỡ chữ", b.size)}
          <Check label="Dòng tiêu đề" checked={b.header} onChange={(v) => edit({ header: v })} />
          <Check label="Cột số lượng" checked={b.showQty} onChange={(v) => edit({ showQty: v })} />
          <Check label="Cột đơn giá" checked={b.showPrice} onChange={(v) => edit({ showPrice: v })} />
        </>
      );
    case "totals":
      return (
        <>
          {size("size", "Cỡ chữ", b.size)}
          {size("totalSize", "Cỡ chữ thành tiền", b.totalSize)}
          <Check label="Khách đưa và tiền thối" checked={b.showCash} onChange={(v) => edit({ showCash: v })} />
        </>
      );
    case "image": {
      const redo = async (mode: "logo" | "photo", threshold: number) =>
        edit({ mode, threshold, src: await toBlackWhite(b.original, mode, threshold) });
      return (
        <>
          <NumberInput label="Rộng (%)" value={b.width} min={5} max={100} step={5} onChange={(width) => edit({ width })} />
          <label className="field">
            <span>Kiểu</span>
            <select value={b.mode} onChange={(e) => redo(e.target.value as "logo" | "photo", b.threshold)}>
              <option value="logo">Logo, nét rõ</option>
              <option value="photo">Ảnh chụp</option>
            </select>
          </label>
          <NumberInput
            label="Độ đậm (1-254)"
            value={b.threshold}
            min={1}
            max={254}
            step={10}
            onChange={(t) => redo(b.mode, t)}
          />
          <AlignPicker value={b.align} onChange={(align) => edit({ align })} />
        </>
      );
    }
    case "line":
      return <Check label="Nét đứt" checked={b.dashed} onChange={(v) => edit({ dashed: v })} />;
    case "space":
      return <NumberInput label="Cao (mm)" value={b.height} min={0} max={60} onChange={(height) => edit({ height })} />;
    case "qr":
      return (
        <>
          <NumberInput label="Rộng (mm)" value={b.width} min={15} max={80} onChange={(width) => edit({ width })} />
          <label className="field">
            <span>Chú thích</span>
            <input value={b.caption} maxLength={200} onChange={(e) => edit({ caption: e.target.value })} />
          </label>
        </>
      );
  }
}
