package controllers

import (
	"context"
	"fmt"

	"k8s.io/apimachinery/pkg/runtime"
	ctrl "sigs.k8s.io/controller-runtime"
	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/log"

	loadtestv1alpha1 "loadtest-operator/api/v1alpha1"
)

type LoadTestReconciler struct {
	client.Client
	Scheme *runtime.Scheme
}

func (r *LoadTestReconciler) Reconcile(ctx context.Context, req ctrl.Request) (ctrl.Result, error) {
	logger := log.FromContext(ctx)

	var loadtest loadtestv1alpha1.LoadTest
	if err := r.Get(ctx, req.NamespacedName, &loadtest); err != nil {
		return ctrl.Result{}, client.IgnoreNotFound(err)
	}

	switch loadtest.Status.Phase {
	case "", loadtestv1alpha1.LoadTestPhasePending:
		return r.handlePending(ctx, &loadtest)
	case loadtestv1alpha1.LoadTestPhaseProvisioning:
		return r.handleProvisioning(ctx, &loadtest)
	case loadtestv1alpha1.LoadTestPhaseRunning:
		return r.handleRunning(ctx, &loadtest)
	default:
		return ctrl.Result{}, nil
	}
}

func (r *LoadTestReconciler) handlePending(ctx context.Context, lt *loadtestv1alpha1.LoadTest) (ctrl.Result, error) {
	logger := log.FromContext(ctx)
	logger.Info("transitioning to provisioning", "loadtest", lt.Name)

	lt.Status.Phase = loadtestv1alpha1.LoadTestPhaseProvisioning
	if err := r.Status().Update(ctx, lt); err != nil {
		return ctrl.Result{}, fmt.Errorf("update status: %w", err)
	}
	return ctrl.Result{Requeue: true}, nil
}

func (r *LoadTestReconciler) handleProvisioning(ctx context.Context, lt *loadtestv1alpha1.LoadTest) (ctrl.Result, error) {
	logger := log.FromContext(ctx)
	logger.Info("creating worker pods", "parallelism", lt.Spec.Parallelism)

	lt.Status.Phase = loadtestv1alpha1.LoadTestPhaseRunning
	lt.Status.ActiveWorkers = lt.Spec.Parallelism
	if err := r.Status().Update(ctx, lt); err != nil {
		return ctrl.Result{}, fmt.Errorf("update status: %w", err)
	}
	return ctrl.Result{}, nil
}

func (r *LoadTestReconciler) handleRunning(ctx context.Context, lt *loadtestv1alpha1.LoadTest) (ctrl.Result, error) {
	if lt.Status.CompletedWorkers >= lt.Spec.Parallelism {
		lt.Status.Phase = loadtestv1alpha1.LoadTestPhaseCompleted
		if err := r.Status().Update(ctx, lt); err != nil {
			return ctrl.Result{}, fmt.Errorf("update status: %w", err)
		}
	}
	return ctrl.Result{}, nil
}

func (r *LoadTestReconciler) SetupWithManager(mgr ctrl.Manager) error {
	return ctrl.NewControllerManagedBy(mgr).
		For(&loadtestv1alpha1.LoadTest{}).
		Complete(r)
}
