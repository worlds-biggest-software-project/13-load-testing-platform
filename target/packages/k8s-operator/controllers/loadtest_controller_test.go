package controllers

import (
	"testing"

	loadtestv1alpha1 "loadtest-operator/api/v1alpha1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

func TestCRDValidation_ValidSpec(t *testing.T) {
	lt := &loadtestv1alpha1.LoadTest{
		ObjectMeta: metav1.ObjectMeta{Name: "test-run", Namespace: "default"},
		Spec: loadtestv1alpha1.LoadTestSpec{
			ScenarioID:      "scenario-1",
			RunID:           "run-1",
			Parallelism:     4,
			DurationSeconds: 60,
			TargetVUs:       100,
		},
	}
	if lt.Spec.Parallelism != 4 {
		t.Errorf("expected parallelism 4, got %d", lt.Spec.Parallelism)
	}
	if lt.Spec.TargetVUs != 100 {
		t.Errorf("expected targetVUs 100, got %d", lt.Spec.TargetVUs)
	}
}

func TestCRDValidation_Defaults(t *testing.T) {
	lt := &loadtestv1alpha1.LoadTest{
		Spec: loadtestv1alpha1.LoadTestSpec{
			ScenarioID: "s1",
			RunID:      "r1",
			Parallelism: 1,
			DurationSeconds: 30,
			TargetVUs: 10,
		},
	}
	if lt.Spec.Image != "" {
		t.Error("expected empty image for default")
	}
	if lt.Spec.CPULimit != "" {
		t.Error("expected empty cpuLimit for default")
	}
}

func TestPodBuilder_CreatesCorrectPod(t *testing.T) {
	lt := &loadtestv1alpha1.LoadTest{
		ObjectMeta: metav1.ObjectMeta{Name: "test-run", Namespace: "default"},
		Spec: loadtestv1alpha1.LoadTestSpec{
			RunID:       "run-1",
			Parallelism: 4,
			TargetVUs:   100,
			DurationSeconds: 60,
		},
	}

	pod := BuildWorkerPod(lt, 0)
	if pod.Name != "test-run-worker-0" {
		t.Errorf("unexpected pod name: %s", pod.Name)
	}
	if pod.Labels["loadtest.io/run-id"] != "run-1" {
		t.Error("missing run-id label")
	}
	if len(pod.Spec.Containers) != 1 {
		t.Errorf("expected 1 container, got %d", len(pod.Spec.Containers))
	}
}

func TestPodBuilder_ResourceLimits(t *testing.T) {
	lt := &loadtestv1alpha1.LoadTest{
		ObjectMeta: metav1.ObjectMeta{Name: "custom", Namespace: "default"},
		Spec: loadtestv1alpha1.LoadTestSpec{
			RunID:       "run-2",
			Parallelism: 2,
			TargetVUs:   50,
			DurationSeconds: 120,
			CPULimit:    "2",
			MemoryLimit: "1Gi",
		},
	}

	pod := BuildWorkerPod(lt, 1)
	limits := pod.Spec.Containers[0].Resources.Limits
	if limits.Cpu().String() != "2" {
		t.Errorf("unexpected CPU limit: %s", limits.Cpu().String())
	}
	if limits.Memory().String() != "1Gi" {
		t.Errorf("unexpected memory limit: %s", limits.Memory().String())
	}
}
