package main

import (
	"math"
	"reflect"
	"testing"
)

func toy() Input {
	return Input{Caps: map[string]int{"calls": 1}, Depth: 3, Actions: map[string]map[string]int{"free": {"calls": 0}, "spend": {"calls": 1}}}
}
func TestBinomialTail(t *testing.T) {
	r, err := study(toy(), 200)
	if err != nil {
		t.Fatal(err)
	}
	if r.Baseline.Rejection != .5 || r.Sensitivity[0].Relaxed != .125 || r.Baseline.ExpectedSteps != 2.75 {
		t.Fatal(r)
	}
	if *r.Baseline.Timeline[2].Hazard != 1./3 {
		t.Fatal(r)
	}
}
func TestJointFailure(t *testing.T) {
	x := Input{Caps: map[string]int{"a": 1, "b": 1}, Depth: 4, Actions: map[string]map[string]int{"pair": {"a": 1, "b": 1}}}
	r, err := study(x, 100)
	if err != nil {
		t.Fatal(err)
	}
	if r.Baseline.FirstSets["a+b"] != 1 || r.Baseline.Timeline[2].Hazard != nil {
		t.Fatal(r)
	}
	for _, a := range r.Sensitivity {
		if a.Prevented != 0 {
			t.Fatal(a)
		}
	}
}
func TestWeighted(t *testing.T) {
	x := toy()
	x.Weights = map[string]float64{"free": 3, "spend": 1}
	r, err := study(x, 100)
	if err != nil {
		t.Fatal(err)
	}
	if r.Baseline.Rejection != 10./64 {
		t.Fatal(r)
	}
	again, _ := study(x, 100)
	if !reflect.DeepEqual(r, again) {
		t.Fatal("non-reproducible")
	}
}
func TestOverflow(t *testing.T) {
	x := toy()
	x.Caps["calls"] = math.MaxInt - 2
	x.Actions["spend"]["calls"] = math.MaxInt - 3
	r, err := study(x, 100)
	if err != nil || r.Baseline.Rejection != 0.5 {
		t.Fatal(r, err)
	}
}
func TestInvalid(t *testing.T) {
	x := toy()
	if _, err := study(x, 1); err == nil {
		t.Fatal("edge budget ignored")
	}
	x.Weights = map[string]float64{"free": 0, "spend": 0}
	if _, err := study(x, 100); err == nil {
		t.Fatal("invalid distribution accepted")
	}
}
