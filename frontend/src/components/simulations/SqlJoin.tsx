import { useMemo, useState } from "react";
import { SimFrame, Stepper } from "./SimFrame";
import type { SimProps } from "./types";

type Student = { id: number; name: string };
type Mark = { id: number; student_id: number; subject: string; score: number };

export function SqlJoin({ onExplain }: SimProps) {
  const [students, setStudents] = useState<Student[]>([
    { id: 1, name: "Aarav" },
    { id: 2, name: "Bhavya" },
    { id: 3, name: "Chen" },
    { id: 4, name: "Divya" },
  ]);
  const [marks, setMarks] = useState<Mark[]>([
    { id: 1, student_id: 1, subject: "DBMS", score: 82 },
    { id: 2, student_id: 2, subject: "DBMS", score: 91 },
    { id: 3, student_id: 2, subject: "OS", score: 76 },
    { id: 4, student_id: 9, subject: "DBMS", score: 68 },
  ]);
  const [joinType, setJoinType] = useState("INNER");
  const [step, setStep] = useState(0);

  const rows = useMemo(() => {
    const result: { student: string | null; subject: string | null; score: number | null; type: string; studentId: number | null }[] = [];
    students.forEach((student) => {
      const matches = marks.filter((mark) => mark.student_id === student.id);
      if (matches.length) {
        matches.forEach((mark) => result.push({ student: student.name, subject: mark.subject, score: mark.score, type: "matched", studentId: student.id }));
      } else if (joinType === "LEFT" || joinType === "FULL") {
        result.push({ student: student.name, subject: null, score: null, type: "left-only", studentId: student.id });
      }
    });
    if (joinType === "RIGHT" || joinType === "FULL") {
      marks
        .filter((mark) => !students.some((student) => student.id === mark.student_id))
        .forEach((mark) => result.push({ student: null, subject: mark.subject, score: mark.score, type: "right-only", studentId: mark.student_id }));
    }
    return result;
  }, [students, marks, joinType]);

  const activeStudent = students[Math.min(step, students.length - 1)];
  const reset = () => {
    setStudents([
      { id: 1, name: "Aarav" },
      { id: 2, name: "Bhavya" },
      { id: 3, name: "Chen" },
      { id: 4, name: "Divya" },
    ]);
    setMarks([
      { id: 1, student_id: 1, subject: "DBMS", score: 82 },
      { id: 2, student_id: 2, subject: "DBMS", score: 91 },
      { id: 3, student_id: 2, subject: "OS", score: 76 },
      { id: 4, student_id: 9, subject: "DBMS", score: 68 },
    ]);
    setJoinType("INNER");
    setStep(0);
  };

  return (
    <SimFrame
      title="SQL join visualiser"
      blurb="Compare the two tables row by row and watch which rows survive each join type."
      details={`${joinType} JOIN students ON students.id = marks.student_id. Students: ${students.length}, marks rows: ${marks.length}. Result rows: ${rows.length}. Current probing student: ${activeStudent?.name} (id ${activeStudent?.id}) has ${marks.filter((mark) => mark.student_id === activeStudent?.id).length} matching mark rows. Result: ${rows.map((row) => `${row.student ?? "NULL"}/${row.subject ?? "NULL"}/${row.score ?? "NULL"}`).join(" | ")}.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {["INNER", "LEFT", "RIGHT", "FULL"].map((type) => (
              <button
                key={type}
                onClick={() => {
                  setJoinType(type);
                  setStep(0);
                }}
                className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-semibold ${
                  joinType === type ? "border-brand bg-brand text-white" : "border-line bg-card2 text-muted hover:text-ink"
                }`}
              >
                {type}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-line bg-card p-2">
              <div className="mb-1 font-mono text-[9px] font-bold tracking-wide text-brand uppercase">students</div>
              {students.map((student) => (
                <div key={student.id} className={`flex items-center gap-1.5 rounded px-1 py-0.5 text-[10.5px] ${activeStudent?.id === student.id ? "bg-brandsoft" : ""}`}>
                  <span className="w-3 font-mono text-muted">{student.id}</span>
                  <input
                    value={student.name}
                    onChange={(event) => setStudents((current) => current.map((item) => (item.id === student.id ? { ...item, name: event.target.value } : item)))}
                    className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 text-ink focus:border-line focus:outline-none"
                  />
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-line bg-card p-2">
              <div className="mb-1 font-mono text-[9px] font-bold tracking-wide text-cyan-500 uppercase">marks</div>
              {marks.map((mark) => (
                <div key={mark.id} className={`flex items-center gap-1 rounded px-1 py-0.5 text-[10.5px] ${mark.student_id === activeStudent?.id ? "bg-cyan-500/10" : ""}`}>
                  <span className="w-3 font-mono text-muted">{mark.student_id}</span>
                  <input
                    value={mark.subject}
                    onChange={(event) => setMarks((current) => current.map((item) => (item.id === mark.id ? { ...item, subject: event.target.value } : item)))}
                    className="w-14 rounded border border-transparent bg-transparent px-1 text-ink focus:border-line focus:outline-none"
                  />
                  <input
                    type="number"
                    value={mark.score}
                    onChange={(event) => setMarks((current) => current.map((item) => (item.id === mark.id ? { ...item, score: Number(event.target.value) || 0 } : item)))}
                    className="w-12 rounded border border-transparent bg-transparent px-1 font-mono text-ink focus:border-line focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
          <Stepper index={Math.min(step, students.length - 1)} total={students.length} onChange={setStep} />
        </div>
      }
      output={
        <div className="space-y-2">
          <div className="rounded-lg border border-line bg-card2/50 p-2 font-mono text-[10.5px] text-ink/85">
            SELECT students.name, marks.subject, marks.score<br />
            FROM students {joinType} JOIN marks ON students.id = marks.student_id;
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[10.5px]">
              <thead className="text-muted">
                <tr><td className="py-1">name</td><td>subject</td><td>score</td><td>row type</td></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row, index) => (
                  <tr key={index} className={row.type === "matched" ? "text-ink/85" : row.type === "left-only" ? "bg-warn/5 text-warn" : "bg-cyan-500/5 text-cyan-600 dark:text-cyan-300"}>
                    <td className="py-1">{row.student ?? <span className="text-muted italic">NULL</span>}</td>
                    <td>{row.subject ?? <span className="text-muted italic">NULL</span>}</td>
                    <td>{row.score ?? <span className="text-muted italic">NULL</span>}</td>
                    <td className="text-[9px]">{row.type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-[10px] leading-relaxed text-muted">
            {joinType === "INNER" && "INNER JOIN keeps only rows with a match on both sides."}
            {joinType === "LEFT" && "LEFT JOIN keeps every left row; unmatched students get NULL marks."}
            {joinType === "RIGHT" && "RIGHT JOIN keeps every right row; mark for student 9 has no matching student."}
            {joinType === "FULL" && "FULL OUTER JOIN keeps unmatched rows from both sides."}
          </div>
        </div>
      }
    />
  );
}
