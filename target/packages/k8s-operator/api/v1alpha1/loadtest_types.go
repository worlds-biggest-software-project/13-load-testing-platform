package v1alpha1

import (
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
)

type LoadTestPhase string

const (
	LoadTestPhasePending       LoadTestPhase = "Pending"
	LoadTestPhaseProvisioning  LoadTestPhase = "Provisioning"
	LoadTestPhaseRunning       LoadTestPhase = "Running"
	LoadTestPhaseCompleted     LoadTestPhase = "Completed"
	LoadTestPhaseFailed        LoadTestPhase = "Failed"
)

type LoadTestSpec struct {
	ScenarioID     string `json:"scenarioId"`
	RunID          string `json:"runId"`
	Parallelism    int32  `json:"parallelism"`
	DurationSeconds int32 `json:"durationSeconds"`
	TargetVUs      int32  `json:"targetVUs"`

	Image          string `json:"image,omitempty"`
	CPULimit       string `json:"cpuLimit,omitempty"`
	MemoryLimit    string `json:"memoryLimit,omitempty"`
	RedisURL       string `json:"redisUrl,omitempty"`
	APIURL         string `json:"apiUrl,omitempty"`
}

type LoadTestStatus struct {
	Phase          LoadTestPhase `json:"phase,omitempty"`
	ActiveWorkers  int32         `json:"activeWorkers,omitempty"`
	ReadyWorkers   int32         `json:"readyWorkers,omitempty"`
	CompletedWorkers int32       `json:"completedWorkers,omitempty"`
	StartTime      *metav1.Time  `json:"startTime,omitempty"`
	CompletionTime *metav1.Time  `json:"completionTime,omitempty"`
	Message        string        `json:"message,omitempty"`
}

// +kubebuilder:object:root=true
// +kubebuilder:subresource:status
// +kubebuilder:printcolumn:name="Phase",type=string,JSONPath=".status.phase"
// +kubebuilder:printcolumn:name="Workers",type=integer,JSONPath=".spec.parallelism"
// +kubebuilder:printcolumn:name="Active",type=integer,JSONPath=".status.activeWorkers"
type LoadTest struct {
	metav1.TypeMeta   `json:",inline"`
	metav1.ObjectMeta `json:"metadata,omitempty"`
	Spec   LoadTestSpec   `json:"spec,omitempty"`
	Status LoadTestStatus `json:"status,omitempty"`
}

// +kubebuilder:object:root=true
type LoadTestList struct {
	metav1.TypeMeta `json:",inline"`
	metav1.ListMeta `json:"metadata,omitempty"`
	Items           []LoadTest `json:"items"`
}
