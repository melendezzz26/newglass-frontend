# Pruebas de componentes del frontend

Pantallas y componentes de React renderizados con Vitest y Testing Library: formularios, tablas, diálogos, accesibilidad y mensajes de error.

- **Fecha de ejecución:** 2026-12-18 01:18:10 (hora de Lima)
- **Estado:** CON FALLOS
- **Resultado:** 773/775 aprobadas; 2 fallidas; 0 con error; 0 omitidas; 45.1 s
- **Entorno:** Windows_NT 10.0.26300, Node v22.20.0, 32 CPU
- **PDF:** `componentes-latest.pdf` · **Captura de la terminal:** `componentes-terminal.png`

## Comando

```
npx vitest run
```

## Resultado por archivo

| Archivo | Total | Aprobadas | Fallidas | Omitidas | Segundos |
|---|---:|---:|---:|---:|---:|
| `src/features/authentication/__tests__/permissions.test.jsx` | 11 | 11 | 0 | 0 | 0.02 |
| `src/features/authentication/__tests__/sessionCheck.test.jsx` | 4 | 4 | 0 | 0 | 0.67 |
| `src/features/dashboard/__tests__/dashboardApi.test.jsx` | 12 | 12 | 0 | 0 | 0.04 |
| `src/features/dashboard/__tests__/dashboardModel.test.jsx` | 24 | 24 | 0 | 0 | 0.04 |
| `src/features/dashboard/__tests__/DashboardNavigation.test.jsx` | 12 | 12 | 0 | 0 | 7.53 |
| `src/features/dashboard/__tests__/DashboardPage.test.jsx` | 18 | 18 | 0 | 0 | 5.68 |
| `src/features/dashboard/__tests__/useDashboard.test.jsx` | 9 | 9 | 0 | 0 | 0.75 |
| `src/features/inventory/__tests__/Hu014Inventory.test.jsx` | 34 | 34 | 0 | 0 | 26.06 |
| `src/features/inventory/__tests__/inventoryApi.test.jsx` | 30 | 30 | 0 | 0 | 0.57 |
| `src/features/inventory/__tests__/InventoryPage.test.jsx` | 7 | 7 | 0 | 0 | 4.68 |
| `src/features/inventory/__tests__/PlanchaLimits.test.jsx` | 2 | 2 | 0 | 0 | 0.56 |
| `src/features/inventory/__tests__/RegistrarRetazoGeometry.test.jsx` | 4 | 4 | 0 | 0 | 5.99 |
| `src/features/inventory/__tests__/RemnantOrigin.test.jsx` | 8 | 8 | 0 | 0 | 1 |
| `src/features/optimization/__tests__/AdmissionDiagnostic.test.jsx` | 6 | 6 | 0 | 0 | 0.04 |
| `src/features/optimization/__tests__/CalculationPreview.test.jsx` | 4 | 4 | 0 | 0 | 0.67 |
| `src/features/optimization/__tests__/ComparisonApiV2.test.jsx` | 5 | 5 | 0 | 0 | 0.05 |
| `src/features/optimization/__tests__/ComparisonContract.test.jsx` | 2 | 2 | 0 | 0 | 0.02 |
| `src/features/optimization/__tests__/ComparisonLifecycle.test.jsx` | 23 | 23 | 0 | 0 | 0.44 |
| `src/features/optimization/__tests__/ComparisonV2Contract.test.jsx` | 21 | 21 | 0 | 0 | 0.06 |
| `src/features/optimization/__tests__/ComparisonWorkspace.test.jsx` | 10 | 10 | 0 | 0 | 11.57 |
| `src/features/optimization/__tests__/ComparisonWorkspaceV2.test.jsx` | 36 | 34 | 2 | 0 | 34.29 |
| `src/features/optimization/__tests__/ContractRunUI.test.jsx` | 21 | 21 | 0 | 0 | 5.87 |
| `src/features/optimization/__tests__/CuttingWork.test.jsx` | 5 | 5 | 0 | 0 | 1.77 |
| `src/features/optimization/__tests__/GroupRasterInspection.test.jsx` | 6 | 6 | 0 | 0 | 3.45 |
| `src/features/optimization/__tests__/Hu015Rasterization.test.jsx` | 39 | 39 | 0 | 0 | 16.06 |
| `src/features/optimization/__tests__/LoadControlFeedback.test.jsx` | 8 | 8 | 0 | 0 | 3.61 |
| `src/features/optimization/__tests__/MaterialTrace.test.jsx` | 8 | 8 | 0 | 0 | 0.57 |
| `src/features/optimization/__tests__/optimizationApi.test.jsx` | 25 | 25 | 0 | 0 | 0.06 |
| `src/features/optimization/__tests__/OptimizationPage.test.jsx` | 15 | 15 | 0 | 0 | 7.86 |
| `src/features/optimization/__tests__/OptimizationVisualizations.test.jsx` | 8 | 8 | 0 | 0 | 0.52 |
| `src/features/optimization/__tests__/OrderingEventLimit.test.jsx` | 4 | 4 | 0 | 0 | 0.06 |
| `src/features/optimization/__tests__/OriginalMeasures.test.jsx` | 3 | 3 | 0 | 0 | 3.75 |
| `src/features/optimization/__tests__/PendingOrdersRealtime.test.jsx` | 3 | 3 | 0 | 0 | 0.2 |
| `src/features/optimization/__tests__/PendingOrdersSource.test.jsx` | 2 | 2 | 0 | 0 | 0.01 |
| `src/features/optimization/__tests__/PieceInspectionModel.test.jsx` | 3 | 3 | 0 | 0 | 0.03 |
| `src/features/optimization/__tests__/PieceInspector.test.jsx` | 7 | 7 | 0 | 0 | 2.15 |
| `src/features/optimization/__tests__/PlacementScene3D.test.jsx` | 9 | 9 | 0 | 0 | 3.36 |
| `src/features/optimization/__tests__/ResultsLayout.test.jsx` | 4 | 4 | 0 | 0 | 1.3 |
| `src/features/optimization/__tests__/runApi.test.jsx` | 12 | 12 | 0 | 0 | 0.07 |
| `src/features/optimization/__tests__/RunVisualization.test.jsx` | 6 | 6 | 0 | 0 | 1.21 |
| `src/features/optimization/__tests__/UnifiedOptimization.test.jsx` | 6 | 6 | 0 | 0 | 1.97 |
| `src/features/optimization/__tests__/UseDurableRun.test.jsx` | 5 | 5 | 0 | 0 | 0.37 |
| `src/features/optimization/__tests__/VisualContract.test.jsx` | 4 | 4 | 0 | 0 | 0.05 |
| `src/features/optimization/__tests__/VisualState.test.jsx` | 7 | 7 | 0 | 0 | 0.05 |
| `src/features/orders/__tests__/BulkImportAddToOrder.test.jsx` | 16 | 16 | 0 | 0 | 26.07 |
| `src/features/orders/__tests__/BulkImportPanel.test.jsx` | 8 | 8 | 0 | 0 | 5.55 |
| `src/features/orders/__tests__/BulkOrdersImport.test.jsx` | 1 | 1 | 0 | 0 | 0.68 |
| `src/features/orders/__tests__/bulkOrdersModel.test.js` | 3 | 3 | 0 | 0 | 0.02 |
| `src/features/orders/__tests__/ConstrainedPieceEditor.test.jsx` | 10 | 10 | 0 | 0 | 13.43 |
| `src/features/orders/__tests__/CustomPieceEditor.test.jsx` | 26 | 26 | 0 | 0 | 25.14 |
| `src/features/orders/__tests__/FormularioPedido.test.jsx` | 4 | 4 | 0 | 0 | 3.24 |
| `src/features/orders/__tests__/GestionPedidos.test.jsx` | 23 | 23 | 0 | 0 | 9.24 |
| `src/features/orders/__tests__/KeyboardFocus.test.jsx` | 5 | 5 | 0 | 0 | 6.89 |
| `src/features/orders/__tests__/MaterialGroups.test.jsx` | 7 | 7 | 0 | 0 | 6.6 |
| `src/features/orders/__tests__/NuevoPedido.test.jsx` | 14 | 14 | 0 | 0 | 15.79 |
| `src/features/orders/__tests__/NuevoPedidoFeedback.test.jsx` | 5 | 5 | 0 | 0 | 2.73 |
| `src/features/orders/__tests__/NuevoPedidoT03.test.jsx` | 13 | 13 | 0 | 0 | 12.58 |
| `src/features/orders/__tests__/OrderClientSelector.test.jsx` | 20 | 20 | 0 | 0 | 4.85 |
| `src/features/orders/__tests__/OrderSaveHint.test.jsx` | 1 | 1 | 0 | 0 | 0.75 |
| `src/features/orders/__tests__/sheetFit.test.js` | 6 | 6 | 0 | 0 | 0.01 |
| `src/features/orders/__tests__/TeacherFeedback.test.jsx` | 3 | 3 | 0 | 0 | 2.41 |
| `src/features/users/__tests__/RolePermissions.test.jsx` | 12 | 12 | 0 | 0 | 3.45 |
| `src/features/users/__tests__/userFilters.test.jsx` | 8 | 8 | 0 | 0 | 0.02 |
| `src/features/users/__tests__/userFormRules.test.js` | 4 | 4 | 0 | 0 | 0.01 |
| `src/features/users/__tests__/UsersPage.test.jsx` | 5 | 5 | 0 | 0 | 1.84 |
| `src/features/users/__tests__/UsersPageFilters.test.jsx` | 5 | 5 | 0 | 0 | 1.71 |
| `src/features/users/__tests__/UsersPageManagement.test.jsx` | 5 | 5 | 0 | 0 | 2.38 |
| `src/shared/__tests__/httpErrors.test.js` | 23 | 23 | 0 | 0 | 0.06 |
| `src/shared/__tests__/numericLimits.test.js` | 15 | 15 | 0 | 0 | 0.02 |
| `src/shared/__tests__/serverEvents.test.js` | 8 | 8 | 0 | 0 | 0.5 |
| `src/shared/__tests__/sidebarNavigation.test.jsx` | 5 | 5 | 0 | 0 | 2.66 |
| `src/shared/__tests__/stagingNavigation.test.jsx` | 1 | 1 | 0 | 0 | 2.13 |
| `src/shared/components/__tests__/ConfirmDialog.test.jsx` | 7 | 7 | 0 | 0 | 1.19 |
| `src/shared/components/__tests__/ErrorBoundary.test.jsx` | 3 | 3 | 0 | 0 | 0.44 |
| `src/shared/components/__tests__/FeedbackMessage.test.jsx` | 5 | 5 | 0 | 0 | 0.28 |
| `src/shared/components/__tests__/FieldError.test.jsx` | 2 | 2 | 0 | 0 | 0.27 |
| `src/shared/components/__tests__/LoadingAndEmptyState.test.jsx` | 4 | 4 | 0 | 0 | 0.36 |
| `src/shared/hooks/__tests__/useManagementView.test.jsx` | 6 | 6 | 0 | 0 | 0.1 |

## Pruebas fallidas

- `src/features/optimization/__tests__/ComparisonWorkspaceV2.test.jsx` — manual v2 confirmation keeps history after reload, lost response=false: Test timed out in 5000ms.
- `src/features/optimization/__tests__/ComparisonWorkspaceV2.test.jsx` — manual v2 confirmation keeps history after reload, lost response=true: Test timed out in 5000ms.
