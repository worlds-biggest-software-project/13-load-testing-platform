{{/*
Expand the name of the chart.
*/}}
{{- define "load-testing-platform.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "load-testing-platform.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "load-testing-platform.labels" -}}
helm.sh/chart: {{ include "load-testing-platform.name" . }}-{{ .Chart.Version | replace "+" "_" }}
{{ include "load-testing-platform.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "load-testing-platform.selectorLabels" -}}
app.kubernetes.io/name: {{ include "load-testing-platform.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}
