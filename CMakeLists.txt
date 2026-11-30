cmake_minimum_required(VERSION 3.20)

project(proofmath
  VERSION 1.0.0
  DESCRIPTION "PROOFMATH ISO C17 Numerical Computation Engine"
  LANGUAGES C
)

set(CMAKE_C_STANDARD 17)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

option(PROOFMATH_BUILD_WASM "Build WebAssembly target via Emscripten" OFF)
option(PROOFMATH_ENABLE_SANITIZERS "Enable ASan/UBSan where supported in Debug builds" OFF)
include(CTest)

set(PROOFMATH_ENGINE_BUILD_ID "c17-v1.0.0" CACHE STRING "Engine build identifier")
if(PROOFMATH_BUILD_WASM)
  set(PROOFMATH_TARGET_NAME "wasm")
else()
  set(PROOFMATH_TARGET_NAME "native")
endif()

set(PROOFMATH_CORE_SOURCES
  engine/src/core/status.c
  engine/src/core/validation.c
  engine/src/core/numeric_capabilities.c
  engine/src/vector.c
  engine/src/matrix.c
  engine/src/linear_solver.c
  engine/src/statistics.c
  engine/src/verification.c
)

add_library(proofmath_engine STATIC ${PROOFMATH_CORE_SOURCES})

target_include_directories(proofmath_engine
  PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}/engine/include
  PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/engine/src
)

target_compile_definitions(proofmath_engine
  PUBLIC
    PROOFMATH_VERSION_STRING="${PROJECT_VERSION}"
    PROOFMATH_ENGINE_BUILD_ID="${PROOFMATH_ENGINE_BUILD_ID}-${PROOFMATH_TARGET_NAME}"
    PROOFMATH_BUILD_TARGET="${PROOFMATH_TARGET_NAME}"
)

# Strict C17 flags and explicitly forbid fast-math transformations.
if(MSVC AND NOT PROOFMATH_BUILD_WASM)
  target_compile_options(proofmath_engine PRIVATE /std:c17 /W4 /WX /fp:precise)
else()
  target_compile_options(proofmath_engine PRIVATE
    -std=c17
    -Wall
    -Wextra
    -Wpedantic
    -Werror
    -fno-fast-math
  )
  if(PROOFMATH_ENABLE_SANITIZERS AND CMAKE_BUILD_TYPE STREQUAL "Debug" AND NOT PROOFMATH_BUILD_WASM)
    target_compile_options(proofmath_engine PUBLIC -fsanitize=address,undefined -fno-omit-frame-pointer)
    target_link_options(proofmath_engine PUBLIC -fsanitize=address,undefined)
  endif()
endif()

if(NOT WIN32 AND NOT PROOFMATH_BUILD_WASM)
  target_link_libraries(proofmath_engine PUBLIC m)
endif()

if(PROOFMATH_BUILD_WASM)
  if(NOT EMSCRIPTEN)
    message(FATAL_ERROR "PROOFMATH_BUILD_WASM=ON requires Emscripten (emcmake cmake ...)")
  endif()

  set(PROOFMATH_WASM_OUTPUT_DIR "${CMAKE_CURRENT_SOURCE_DIR}/web/src/wasm/generated")
  file(MAKE_DIRECTORY "${PROOFMATH_WASM_OUTPUT_DIR}")

  add_executable(proofmath_wasm
    engine/src/wasm_bridge.c
  )

  target_link_libraries(proofmath_wasm PRIVATE proofmath_engine)
  target_compile_options(proofmath_wasm PRIVATE
    -std=c17
    -Wall
    -Wextra
    -Wpedantic
    -Werror
    -fno-fast-math
  )

  set_target_properties(proofmath_wasm PROPERTIES
    OUTPUT_NAME "proofmath_engine"
    SUFFIX ".js"
    RUNTIME_OUTPUT_DIRECTORY "${PROOFMATH_WASM_OUTPUT_DIR}"
    RUNTIME_OUTPUT_DIRECTORY_RELEASE "${PROOFMATH_WASM_OUTPUT_DIR}"
    RUNTIME_OUTPUT_DIRECTORY_DEBUG "${PROOFMATH_WASM_OUTPUT_DIR}"
  )

  target_link_options(proofmath_wasm PRIVATE
    -sMODULARIZE=1
    -sEXPORT_ES6=1
    -sEXPORT_NAME=createProofmathModule
    -sENVIRONMENT=web,worker,node
    -sALLOW_MEMORY_GROWTH=1
    -sINITIAL_MEMORY=16777216
    -sSTACK_SIZE=2097152
    -sNO_EXIT_RUNTIME=1
    -sFILESYSTEM=0
    -sASSERTIONS=0
    "-sEXPORTED_RUNTIME_METHODS=['ccall','cwrap','UTF8ToString','HEAPF64','HEAPU8','HEAP32']"
    "-sEXPORTED_FUNCTIONS=['_malloc','_free','_pm_wasm_alloc_bytes','_pm_wasm_free','_pm_wasm_engine_version','_pm_wasm_engine_build_id','_pm_wasm_build_target','_pm_wasm_check_capabilities','_pm_wasm_cap_supported','_pm_wasm_cap_radix','_pm_wasm_cap_mant_dig','_pm_wasm_cap_max_exp','_pm_wasm_cap_min_exp','_pm_wasm_cap_sizeof_double','_pm_wasm_vector_add','_pm_wasm_vector_subtract','_pm_wasm_vector_dot','_pm_wasm_vector_norm','_pm_wasm_matrix_add','_pm_wasm_matrix_subtract','_pm_wasm_matrix_multiply','_pm_wasm_matrix_transpose','_pm_wasm_solve_linear_system','_pm_wasm_compute_statistics','_pm_wasm_last_status','_pm_wasm_last_verification_state','_pm_wasm_last_error_message','_pm_wasm_last_error_row','_pm_wasm_last_error_col','_pm_wasm_last_error_index','_pm_wasm_last_scalar','_pm_wasm_solver_norm_r_inf','_pm_wasm_solver_norm_a_inf','_pm_wasm_solver_norm_x_inf','_pm_wasm_solver_norm_b_inf','_pm_wasm_solver_backward_error','_pm_wasm_solver_backward_error_defined','_pm_wasm_solver_residual_threshold','_pm_wasm_solver_residual_passed','_pm_wasm_solver_near_singular','_pm_wasm_solver_min_pivot_abs','_pm_wasm_solver_warning_message','_pm_wasm_stats_count','_pm_wasm_stats_min','_pm_wasm_stats_max','_pm_wasm_stats_mean','_pm_wasm_stats_median','_pm_wasm_stats_pop_variance','_pm_wasm_stats_pop_stddev','_pm_wasm_stats_sample_variance','_pm_wasm_stats_sample_stddev','_pm_wasm_stats_sample_defined','_pm_wasm_stats_warning_message']"
  )
endif()

if(BUILD_TESTING AND NOT PROOFMATH_BUILD_WASM)
  enable_testing()

  add_executable(proofmath_cli_runner
    engine/tests/cli_runner.c
  )
  target_link_libraries(proofmath_cli_runner PRIVATE proofmath_engine)
  if(MSVC)
    target_compile_options(proofmath_cli_runner PRIVATE /std:c17 /W4 /WX /fp:precise)
  else()
    target_compile_options(proofmath_cli_runner PRIVATE -std=c17 -Wall -Wextra -Wpedantic -Werror -fno-fast-math)
  endif()

  set(PROOFMATH_TESTS
    test_validation
    test_vector
    test_matrix
    test_linear_solver
    test_statistics
    test_integration
  )

  foreach(TEST_NAME IN LISTS PROOFMATH_TESTS)
    add_executable(${TEST_NAME} engine/tests/${TEST_NAME}.c)
    target_link_libraries(${TEST_NAME} PRIVATE proofmath_engine)
    if(MSVC)
      target_compile_options(${TEST_NAME} PRIVATE /std:c17 /W4 /WX /fp:precise)
    else()
      target_compile_options(${TEST_NAME} PRIVATE -std=c17 -Wall -Wextra -Wpedantic -Werror -fno-fast-math)
    endif()
    add_test(NAME ${TEST_NAME} COMMAND ${TEST_NAME})
  endforeach()
endif()
