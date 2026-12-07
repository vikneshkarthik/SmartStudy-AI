export type ExplainFn = (details: string) => Promise<string>;

export interface SimProps {
  topicId: number;
  topicName: string;
  onExplain: ExplainFn;
  lessonSteps?: { title: string; detail: string }[];
}

export function arrayEquals(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
