package controllers

import (
	"fmt"

	corev1 "k8s.io/api/core/v1"
	"k8s.io/apimachinery/pkg/api/resource"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"

	loadtestv1alpha1 "loadtest-operator/api/v1alpha1"
)

func BuildWorkerPod(lt *loadtestv1alpha1.LoadTest, workerIndex int32) *corev1.Pod {
	workerName := fmt.Sprintf("%s-worker-%d", lt.Name, workerIndex)
	vusPerWorker := lt.Spec.TargetVUs / lt.Spec.Parallelism

	image := lt.Spec.Image
	if image == "" {
		image = "loadtest/engine:latest"
	}

	cpuLimit := lt.Spec.CPULimit
	if cpuLimit == "" {
		cpuLimit = "1"
	}
	memLimit := lt.Spec.MemoryLimit
	if memLimit == "" {
		memLimit = "512Mi"
	}

	labels := map[string]string{
		"app.kubernetes.io/name":       "loadtest-worker",
		"app.kubernetes.io/instance":   lt.Name,
		"app.kubernetes.io/managed-by": "loadtest-operator",
		"loadtest.io/run-id":           lt.Spec.RunID,
		"loadtest.io/worker-index":     fmt.Sprintf("%d", workerIndex),
	}

	return &corev1.Pod{
		ObjectMeta: metav1.ObjectMeta{
			Name:      workerName,
			Namespace: lt.Namespace,
			Labels:    labels,
		},
		Spec: corev1.PodSpec{
			RestartPolicy: corev1.RestartPolicyNever,
			Containers: []corev1.Container{
				{
					Name:  "worker",
					Image: image,
					Env: []corev1.EnvVar{
						{Name: "WORKER_ID", Value: workerName},
						{Name: "RUN_ID", Value: lt.Spec.RunID},
						{Name: "VUS", Value: fmt.Sprintf("%d", vusPerWorker)},
						{Name: "DURATION", Value: fmt.Sprintf("%d", lt.Spec.DurationSeconds)},
						{Name: "REDIS_URL", Value: lt.Spec.RedisURL},
						{Name: "API_URL", Value: lt.Spec.APIURL},
					},
					Resources: corev1.ResourceRequirements{
						Limits: corev1.ResourceList{
							corev1.ResourceCPU:    resource.MustParse(cpuLimit),
							corev1.ResourceMemory: resource.MustParse(memLimit),
						},
						Requests: corev1.ResourceList{
							corev1.ResourceCPU:    resource.MustParse("100m"),
							corev1.ResourceMemory: resource.MustParse("128Mi"),
						},
					},
				},
			},
		},
	}
}
