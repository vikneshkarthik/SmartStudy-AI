import { useState } from "react";
import { SimFrame } from "./SimFrame";
import type { SimProps } from "./types";

type ClassDef = {
  name: string;
  parent: string | null;
  fields: { name: string; value: string }[];
  methods: { name: string; body: string; overrides?: string }[];
};

const CLASSES: Record<string, ClassDef> = {
  Animal: {
    name: "Animal",
    parent: null,
    fields: [{ name: "name", value: "Generic animal" }],
    methods: [
      { name: "sound()", body: "returns \"Some generic sound\"" },
      { name: "describe()", body: "returns name + \" makes \" + sound()" },
    ],
  },
  Dog: {
    name: "Dog",
    parent: "Animal",
    fields: [{ name: "name", value: "Bruno" }, { name: "breed", value: "Labrador" }],
    methods: [
      { name: "sound()", body: "returns \"Woof\"", overrides: "Animal.sound()" },
      { name: "fetch()", body: "returns name + \" fetches the ball\"" },
    ],
  },
  Cat: {
    name: "Cat",
    parent: "Animal",
    fields: [{ name: "name", value: "Mochi" }],
    methods: [
      { name: "sound()", body: "returns \"Meow\"", overrides: "Animal.sound()" },
      { name: "purr()", body: "returns name + \" purrs loudly\"" },
    ],
  },
};

export function Oop({ onExplain }: SimProps) {
  const [objectName, setObjectName] = useState("Bruno");
  const [className, setClassName] = useState("Dog");
  const [log, setLog] = useState<string[]>(["> Dog bruno = new Dog(\"Bruno\");", "→ constructor runs Animal → Dog, object created"]);
  const [created, setCreated] = useState<{ name: string; cls: string }[]>([{ name: "Bruno", cls: "Dog" }]);

  const current = CLASSES[className];
  const inherited = current.parent ? CLASSES[current.parent] : null;

  const createObject = () => {
    const name = objectName.trim() || "unnamed";
    const lines = [
      `> ${className} ${name.toLowerCase().replace(/\s+/g, "")} = new ${className}("${name}");`,
      inherited ? `→ constructor chain: ${inherited.name}() → ${className}()` : `→ constructor ${className}()`,
      `→ fields initialised: ${current.fields.map((field) => `${field.name}=${field.name === "name" ? name : field.value}`).join(", ")}`,
    ];
    setLog((entry) => [...entry, ...lines]);
    setCreated((items) => (items.some((item) => item.name === name) ? items : [...items, { name, cls: className }]));
  };

  const call = (method: string, owner: ClassDef, viaOverride = false) => {
    const name = created.find((item) => item.cls === className)?.name ?? objectName;
    const body = method === "sound()" ? `"${owner.name === "Dog" ? "Woof" : owner.name === "Cat" ? "Meow" : "Some generic sound"}"` : "computed from fields";
    setLog((entry) => [
      ...entry,
      `> ${name.toLowerCase()}.${method}`,
      viaOverride ? `→ dynamic dispatch: ${owner.name}.${method} overrides ${owner.parent}.${method}` : `→ resolved at runtime to ${owner.name}.${method}`,
      `← returns ${body}`,
    ]);
  };

  const reset = () => {
    setObjectName("Bruno");
    setClassName("Dog");
    setLog(["> Dog bruno = new Dog(\"Bruno\");", "→ constructor runs Animal → Dog, object created"]);
    setCreated([{ name: "Bruno", cls: "Dog" }]);
  };

  return (
    <SimFrame
      title="Objects, inheritance and method dispatch"
      blurb="Create objects, call methods and trace exactly which class implementation runs."
      details={`Class ${className} extends ${current.parent ?? "nothing"}. Fields: ${current.fields.map((field) => field.name).join(", ")}. Methods: ${current.methods.map((method) => method.name).join(", ")}. Objects created: ${created.map((item) => `${item.cls} ${item.name}`).join(", ")}. Call log: ${log.slice(-8).join(" | ")}.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(CLASSES).map((name) => (
              <button
                key={name}
                onClick={() => {
                  setClassName(name);
                  setObjectName(CLASSES[name].fields[0].value);
                }}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[10.5px] font-semibold ${
                  className === name ? "border-brand bg-brand text-white" : "border-line bg-card2 text-muted hover:text-ink"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <input value={objectName} onChange={(event) => setObjectName(event.target.value)} className="flex-1 rounded-lg border border-line bg-card px-2 py-1 font-mono text-[11px] text-ink" placeholder="object name" />
            <button onClick={createObject} className="btn-primary px-2.5 py-1 text-[10.5px]">new {className}()</button>
          </div>
          <div className="flex flex-wrap gap-1">
            {current.methods.map((method) => (
              <button key={method.name} onClick={() => call(method.name, current, Boolean(method.overrides))} className="rounded-lg border border-line bg-card px-2 py-1 font-mono text-[10px] text-brand hover:border-brand/40">
                {method.name}
              </button>
            ))}
            {current.parent ? (
              <button onClick={() => call("describe()", CLASSES[current.parent!], false)} className="rounded-lg border border-dashed border-line bg-card px-2 py-1 font-mono text-[10px] text-muted hover:border-brand/40">
                super.describe()
              </button>
            ) : null}
          </div>
        </div>
      }
      output={
        <div className="space-y-2.5">
          <div className="space-y-1.5">
            {Object.values(CLASSES).map((definition) => (
              <div key={definition.name} className="rounded-lg border border-line bg-card2/40 p-2">
                <div className="flex items-center gap-1.5">
                  <span className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${definition.name === className ? "bg-brand text-white" : "bg-card2 text-ink"}`}>{definition.name}</span>
                  {definition.parent ? <span className="text-[9px] text-muted">extends {definition.parent}</span> : <span className="text-[9px] text-muted">base class</span>}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {definition.fields.map((field) => (
                    <span key={field.name} className="rounded bg-card px-1.5 py-0.5 font-mono text-[8.5px] text-muted">{field.name}: {field.value}</span>
                  ))}
                  {definition.methods.map((method) => (
                    <span key={method.name} className={`rounded px-1.5 py-0.5 font-mono text-[8.5px] ${method.overrides ? "bg-warn/15 text-warn" : "bg-card text-ink/70"}`}>{method.name}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="max-h-40 overflow-y-auto rounded-lg border border-line bg-[#070b14] p-2 font-mono text-[9.5px] leading-relaxed text-emerald-300/90">
            {log.map((line, index) => (
              <div key={index} className={line.startsWith(">") ? "text-sky-300" : line.startsWith("←") ? "text-emerald-300" : "text-slate-400"}>
                {line}
              </div>
            ))}
          </div>
          <div className="text-[10px] leading-relaxed text-muted">
            Overridden methods are marked amber. Java resolves them dynamically at runtime, so the object's real class decides
            which implementation runs — that is polymorphism.
          </div>
        </div>
      }
    />
  );
}
