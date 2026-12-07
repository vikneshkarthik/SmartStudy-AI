"""Interactive simulation catalogue.

The AI picks a simulation for each topic from this catalogue; the browser renders
the matching interactive lab. Every entry is a real, working simulation with
editable inputs, step-by-step execution and an output visualisation.
"""
from __future__ import annotations

SIMULATIONS: dict[str, dict[str, str]] = {
    "binary_adder": {
        "title": "Binary Adder — Carry Propagation",
        "blurb": "Add two binary numbers bit by bit and watch the carry ripple through each stage.",
        "tags": "binary addition adder carry logic gates half full digital electronics",
        "lab": "binary_adder",
    },
    "mux": {
        "title": "Multiplexer Channel Selector",
        "blurb": "Switch the select lines and observe which data input reaches the output.",
        "tags": "multiplexer mux select lines digital logic combinational encoder decoder",
        "lab": "mux",
    },
    "truth_table": {
        "title": "Logic Gate / Truth Table Explorer",
        "blurb": "Toggle inputs across every gate, build a truth table and verify Boolean laws.",
        "tags": "boolean algebra logic gates and or not xor truth table karnaugh",
        "lab": "truth_table",
    },
    "cpu_scheduling": {
        "title": "CPU Scheduling Simulator",
        "blurb": "Edit arrival and burst times, then run FCFS, SJF or Round Robin with a live Gantt chart.",
        "tags": "cpu scheduling process arrival burst fcfs sjf round robin operating system",
        "lab": "cpu_scheduling",
    },
    "sql_join": {
        "title": "SQL Join Visualiser",
        "blurb": "Pick two tables and a join type to see matching rows and the resulting relation.",
        "tags": "sql join inner left right full database relational query",
        "lab": "sql_join",
    },
    "sorting": {
        "title": "Sorting Algorithm Stepper",
        "blurb": "Edit an array and step through bubble, selection, insertion or quick sort comparisons.",
        "tags": "sorting bubble selection insertion quick merge algorithm complexity array",
        "lab": "sorting",
    },
    "packet_route": {
        "title": "Packet Routing Simulator",
        "blurb": "Watch packets hop across routers, with TTL, latency and loss accumulating per hop.",
        "tags": "network packet router tcp ip hop latency subnet osi",
        "lab": "packet_route",
    },
    "regression": {
        "title": "Regression Line Explorer",
        "blurb": "Move data points and observe the least-squares line, slope, intercept and R².",
        "tags": "regression linear least squares correlation slope machine learning statistics",
        "lab": "regression",
    },
    "gradient_descent": {
        "title": "Gradient Descent Lab",
        "blurb": "Adjust learning rate and iterations to watch the optimiser walk down the cost curve.",
        "tags": "gradient descent optimisation learning rate neural network cost loss machine learning",
        "lab": "gradient_descent",
    },
    "oop": {
        "title": "Object & Inheritance Explorer",
        "blurb": "Create objects, call methods and trace which class handles each call.",
        "tags": "java oop object class inheritance polymorphism encapsulation method",
        "lab": "oop",
    },
    "big_o": {
        "title": "Big-O Growth Bench",
        "blurb": "Compare operation counts of common complexities as input size grows.",
        "tags": "big o complexity growth rate algorithm analysis time space asymptotic",
        "lab": "big_o",
    },
    "concept_walkthrough": {
        "title": "Guided Concept Walkthrough",
        "blurb": "No single formula fits this topic, so step through a worked real-world scenario.",
        "tags": "theory concept walkthrough example practical",
        "lab": "concept_walkthrough",
    },
}

KEYWORD_ROUTES: list[tuple[tuple[str, ...], str]] = [
    (("binary addition", "adder", "carry"), "binary_adder"),
    (("multiplexer", "mux", "decoder", "encoder"), "mux"),
    (("logic gate", "boolean", "truth table", "karnaugh", "flip flop"), "truth_table"),
    (("scheduling", "fcfs", "sjf", "round robin", "process", "deadlock", "semaphore"), "cpu_scheduling"),
    (("sql", "join", "normalization", "relational", "database", "query"), "sql_join"),
    (("sort", "searching", "array", "linked list", "stack", "queue", "algorithm"), "sorting"),
    (("network", "packet", "routing", "tcp", "osi", "subnet", "ip "), "packet_route"),
    (("regression", "correlation", "least squares"), "regression"),
    (("neural", "gradient", "backpropagation", "optimis", "optimiz", "cost function", "learning rate"), "gradient_descent"),
    (("object", "class", "inheritance", "polymorphism", "java", "encapsulation"), "oop"),
    (("complexity", "big-o", "big o", "asymptotic"), "big_o"),
]


def normalize_choice(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = value.strip().lower().replace("-", "_").replace(" ", "_")
    if cleaned in SIMULATIONS:
        return cleaned
    for key, meta in SIMULATIONS.items():
        if cleaned and (cleaned in key or key in cleaned):
            return key
    return None


def heuristic_choice(topic_name: str, keywords: list[str] | None = None) -> str:
    haystack = " ".join([topic_name, *(keywords or [])]).lower()
    for needles, sim in KEYWORD_ROUTES:
        if any(needle in haystack for needle in needles):
            return sim
    return "concept_walkthrough"


def describe(sim_id: str) -> dict[str, str]:
    meta = SIMULATIONS.get(sim_id) or SIMULATIONS["concept_walkthrough"]
    return {"id": sim_id if sim_id in SIMULATIONS else "concept_walkthrough", **meta}


def catalogue_prompt() -> str:
    lines = [f"- {key}: {meta['blurb']}" for key, meta in SIMULATIONS.items() if key != "concept_walkthrough"]
    return "\n".join(lines)
