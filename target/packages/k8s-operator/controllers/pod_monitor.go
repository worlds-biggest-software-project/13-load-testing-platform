package controllers

import (
	"context"
	"time"

	corev1 "k8s.io/api/core/v1"
	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/log"
)

const defaultTTLAfterCompletion = 30 * time.Minute

type PodMonitor struct {
	client client.Client
	ttl    time.Duration
}

func NewPodMonitor(c client.Client) *PodMonitor {
	return &PodMonitor{client: c, ttl: defaultTTLAfterCompletion}
}

func (m *PodMonitor) CheckHealth(ctx context.Context, pods []corev1.Pod) (healthy, completed, failed int32) {
	logger := log.FromContext(ctx)

	for _, pod := range pods {
		switch pod.Status.Phase {
		case corev1.PodRunning:
			healthy++
		case corev1.PodSucceeded:
			completed++
		case corev1.PodFailed:
			failed++
			logger.Info("worker pod failed", "pod", pod.Name, "reason", pod.Status.Reason)
		}
	}
	return
}

func (m *PodMonitor) CleanupExpired(ctx context.Context, pods []corev1.Pod) error {
	logger := log.FromContext(ctx)
	now := time.Now()

	for _, pod := range pods {
		if pod.Status.Phase != corev1.PodSucceeded && pod.Status.Phase != corev1.PodFailed {
			continue
		}

		var completedAt time.Time
		for _, cs := range pod.Status.ContainerStatuses {
			if cs.State.Terminated != nil {
				completedAt = cs.State.Terminated.FinishedAt.Time
				break
			}
		}

		if !completedAt.IsZero() && now.Sub(completedAt) > m.ttl {
			logger.Info("cleaning up expired pod", "pod", pod.Name)
			if err := m.client.Delete(ctx, &pod); err != nil {
				return err
			}
		}
	}
	return nil
}
