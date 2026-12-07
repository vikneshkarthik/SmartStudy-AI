import type { ComponentType } from "react";
import type { SimProps } from "./types";
import { BinaryAdder } from "./BinaryAdder";
import { Multiplexer } from "./Multiplexer";
import { LogicGate } from "./LogicGate";
import { Scheduler } from "./Scheduler";
import { SqlJoin } from "./SqlJoin";
import { Sorting } from "./Sorting";
import { PacketRoute } from "./PacketRoute";
import { Regression } from "./Regression";
import { GradientDescent } from "./GradientDescent";
import { Oop } from "./Oop";
import { BigO } from "./BigO";
import { ConceptWalkthrough } from "./ConceptWalkthrough";

export const SIMULATIONS: Record<string, { component: ComponentType<SimProps>; title: string }> = {
  binary_adder: { component: BinaryAdder, title: "Binary Adder" },
  mux: { component: Multiplexer, title: "Multiplexer" },
  truth_table: { component: LogicGate, title: "Logic Gates" },
  cpu_scheduling: { component: Scheduler, title: "CPU Scheduling" },
  sql_join: { component: SqlJoin, title: "SQL Joins" },
  sorting: { component: Sorting, title: "Sorting" },
  packet_route: { component: PacketRoute, title: "Packet Routing" },
  regression: { component: Regression, title: "Regression" },
  gradient_descent: { component: GradientDescent, title: "Gradient Descent" },
  oop: { component: Oop, title: "Object Orientation" },
  big_o: { component: BigO, title: "Big-O Growth" },
  concept_walkthrough: { component: ConceptWalkthrough, title: "Concept Walkthrough" },
};

export const SIMULATION_OPTIONS = [
  { id: "binary_adder", label: "Binary adder" },
  { id: "mux", label: "Multiplexer" },
  { id: "truth_table", label: "Logic gates" },
  { id: "cpu_scheduling", label: "CPU scheduling" },
  { id: "sql_join", label: "SQL joins" },
  { id: "sorting", label: "Sorting" },
  { id: "packet_route", label: "Packet routing" },
  { id: "regression", label: "Regression" },
  { id: "gradient_descent", label: "Gradient descent" },
  { id: "oop", label: "Objects & inheritance" },
  { id: "big_o", label: "Big-O growth" },
  { id: "concept_walkthrough", label: "Guided walkthrough" },
];
