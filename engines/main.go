// Command engines propagates probability through a finite resource budget automaton.
package main

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"math"
	"os"
	"slices"
	"strings"
)

type Input struct {
	Caps    map[string]int            `json:"caps"`
	Actions map[string]map[string]int `json:"actions"`
	Depth   int                       `json:"max_depth"`
	Weights map[string]float64        `json:"action_weights"`
}
type Action struct {
	Name   string
	Cost   []int
	Weight float64
}
type Machine struct {
	Names   []string
	Caps    []int
	Actions []Action
	Depth   int
}
type Horizon struct {
	Step         int      `json:"step"`
	LivingStates int      `json:"living_states"`
	Survival     float64  `json:"survival_probability"`
	FirstHit     float64  `json:"first_hit_probability"`
	Hazard       *float64 `json:"conditional_hazard"`
}
type Law struct {
	Timeline      []Horizon          `json:"timeline"`
	FirstSets     map[string]float64 `json:"violated_sets"`
	Trigger       map[string]float64 `json:"trigger_action"`
	ExpectedSteps float64            `json:"expected_steps_including_rejection"`
	Rejection     float64            `json:"rejection_probability"`
}
type Sensitivity struct {
	Resource  string  `json:"resource"`
	Relaxed   float64 `json:"relaxed_rejection"`
	Prevented float64 `json:"prevented_probability"`
}
type Report struct {
	Baseline    Law           `json:"baseline"`
	Sensitivity []Sensitivity `json:"cap_relaxation"`
}

func ordered[T any](m map[string]T) []string {
	a := make([]string, 0, len(m))
	for k := range m {
		a = append(a, k)
	}
	slices.Sort(a)
	return a
}

func compile(in Input) (Machine, error) {
	if len(in.Caps) == 0 || len(in.Actions) == 0 || in.Depth < 0 || in.Depth > 1000 {
		return Machine{}, errors.New("invalid budget, actions or depth")
	}
	m := Machine{Names: ordered(in.Caps), Depth: in.Depth}
	for _, k := range m.Names {
		cap := in.Caps[k]
		if k == "" || strings.Contains(k, "+") || cap < 0 || cap == math.MaxInt {
			return Machine{}, fmt.Errorf("bad cap %q", k)
		}
		m.Caps = append(m.Caps, cap)
	}
	if in.Weights != nil && len(in.Weights) != len(in.Actions) {
		return Machine{}, errors.New("supply weights for all actions")
	}
	var total float64
	for _, name := range ordered(in.Actions) {
		x := in.Actions[name]
		if name == "" || len(x) != len(m.Names) {
			return Machine{}, errors.New("invalid action or incomplete cost vector")
		}
		a := Action{Name: name, Weight: 1}
		if in.Weights != nil {
			weight, ok := in.Weights[name]
			if !ok || weight < 0 {
				return Machine{}, fmt.Errorf("invalid action weight for %s", name)
			}
			a.Weight = weight
		}
		total += a.Weight
		for _, k := range m.Names {
			value, ok := x[k]
			if !ok || value < 0 {
				return Machine{}, fmt.Errorf("invalid action cost for %s / %s", name, k)
			}
			a.Cost = append(a.Cost, value)
		}
		m.Actions = append(m.Actions, a)
	}
	if !(total > 0) || math.IsInf(total, 0) {
		return Machine{}, errors.New("action weights need a finite positive sum")
	}
	for i := range m.Actions {
		m.Actions[i].Weight /= total
	}
	return m, nil
}

type State struct {
	Consumption []int
	Probability float64
}

func transition(m Machine, s State, a Action) ([]int, string) {
	var failed []string
	next := make([]int, len(m.Caps))
	for i, c := range a.Cost {
		if c > m.Caps[i]-s.Consumption[i] {
			failed = append(failed, m.Names[i])
		} else {
			next[i] = s.Consumption[i] + c
		}
	}
	return next, strings.Join(failed, "+")
}

// Sorting keys before each reduction gives repeatable rounding across runs.
func propagate(m Machine, budget *int) (Law, error) {
	result := Law{FirstSets: map[string]float64{}, Trigger: map[string]float64{}, Timeline: []Horizon{}}
	current := map[string]State{"start": {make([]int, len(m.Caps)), 1}}
	survival := 1.0
	for t := 1; t <= m.Depth; t++ {
		result.ExpectedSteps += survival
		next := map[string]State{}
		hit := 0.0
		for _, id := range ordered(current) {
			s := current[id]
			for _, a := range m.Actions {
				if a.Weight == 0 {
					continue
				}
				if *budget <= 0 {
					return Law{}, errors.New("transition budget exhausted")
				}
				*budget--
				probability := a.Weight * s.Probability
				if probability == 0 {
					continue
				}
				v, event := transition(m, s, a)
				if event != "" {
					hit += probability
					result.FirstSets[event] += probability
					result.Trigger[a.Name] += probability
					continue
				}
				key := fmt.Sprint(v)
				next[key] = State{v, next[key].Probability + probability}
				if len(next) > 100000 {
					return Law{}, errors.New("too many reachable states")
				}
			}
		}
		alive := 0.
		for _, key := range ordered(next) {
			alive += next[key].Probability
		}
		if math.Abs(alive+hit-survival) > 1e-8 {
			return Law{}, errors.New("probability mass lost")
		}
		step := Horizon{Step: t, LivingStates: len(next), Survival: alive, FirstHit: hit}
		if survival > 0 {
			ratio := hit / survival
			step.Hazard = &ratio
		}
		result.Timeline = append(result.Timeline, step)
		result.Rejection += hit
		current, survival = next, alive
	}
	return result, nil
}
func study(in Input, budget int) (Report, error) {
	m, err := compile(in)
	if err != nil {
		return Report{}, err
	}
	base, err := propagate(m, &budget)
	if err != nil {
		return Report{}, err
	}
	report := Report{Baseline: base}
	for i, key := range m.Names {
		alt := m
		alt.Caps = slices.Clone(m.Caps)
		alt.Caps[i]++
		law, err := propagate(alt, &budget)
		if err != nil {
			return Report{}, err
		}
		report.Sensitivity = append(report.Sensitivity, Sensitivity{key, law.Rejection, base.Rejection - law.Rejection})
	}
	return report, nil
}
func run() error {
	budget := flag.Int("transitions", 5000000, "combined edge limit across all scenarios")
	flag.Parse()
	var data Input
	if err := json.NewDecoder(os.Stdin).Decode(&data); err != nil {
		return err
	}
	report, err := study(data, *budget)
	if err != nil {
		return err
	}
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	return enc.Encode(report)
}
func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
